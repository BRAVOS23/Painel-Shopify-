import {createHash,randomUUID} from 'node:crypto';
import {expiryForDay} from './access.mjs';
import {isPlatformAdmin} from './roles.mjs';
import {safeId} from './security.mjs';
import {page,pageOptions} from './paging.mjs';

function fail(status,message){throw Object.assign(new Error(message),{status});}
const fields=(body,names)=>body && typeof body==='object' && !Array.isArray(body) && Object.keys(body).every(k=>names.includes(k));
const audit=(tx,db,user,action,detail)=>tx.create(db.doc('platformAudit/'+randomUUID()),{
 actorId:user.uid,at:new Date().toISOString(),action,...detail
});
const codePattern=/^[A-Z0-9-]{3,25}$/;
const couponRef=(db,code)=>db.doc('platformPromotions/'+code);
const usageKey=(code,target)=>createHash('sha256').update(JSON.stringify([code,target])).digest('hex');

export function promotionPrice(gross,percent){
 return Math.round(Math.round(gross*100)*(100-percent)/100)/100;
}
export function validatePromotion(body,now=Date.now()){
 if(!fields(body,['code','percent','expiresOn','limit']) || typeof body.code!=='string' || !codePattern.test(body.code) ||
   !Number.isInteger(body.percent) || body.percent<1 || body.percent>90 ||
   !Number.isInteger(body.limit) || body.limit<1 || body.limit>100000)fail(400,'Usa 3 a 25 letras, algarismos ou hífen, desconto de 1 a 90% e um limite positivo.');
 const expiresAt=expiryForDay(body.expiresOn);
 if(Date.parse(expiresAt)<=now)fail(400,'Escolhe uma data que ainda não passou em Maputo.');
 return {code:body.code,percent:body.percent,expiresAt,limit:body.limit,used:0,enabled:true,revision:1};
}

// The receipt, grant, redemption and audit record share a single transaction.
export async function redeem(tx,db,change,target,at){
 const ref=couponRef(db,change.coupon);
 const offer=(await tx.get(ref)).data();
 if(!offer?.enabled || !(offer.expiresAt>at) || !(offer.used<offer.limit))fail(409,'Cupão indisponível, expirado ou esgotado.');
 const usage=db.doc('promotionUses/'+usageKey(change.coupon,target));
 if((await tx.get(usage)).exists)fail(409,'Esta loja já usou este cupão.');
 if(promotionPrice(change.grossAmount,offer.percent)!==change.amount)fail(400,'O valor recebido não corresponde ao desconto do cupão.');
 tx.update(ref,{used:offer.used+1});
 tx.create(usage,{at});
}
const branding=doc=>({palette:doc?.palette || 'jade',mark:doc?.mark || 'parcel',revision:doc?.revision || 0});
export function installOperations(app,{store,config,admin}){
 const {db}=store;
 const design=db.doc('platformSettings/design');
 app.get('/api/account/appearance',async(_req,res)=>res.json(branding((await design.get()).data())));
 app.post('/api/admin/appearance',admin,async(req,res)=>{
  const input=req.body;
  if(!fields(input,['palette','mark','revision']) || !['jade','ocean','plum'].includes(input.palette) ||
   !['bars','parcel','bag'].includes(input.mark) || !Number.isInteger(input.revision))fail(400,'Tema inválido.');
  const result=await db.runTransaction(async tx=>{
   const previous=branding((await tx.get(design)).data());
   if(previous.revision!==input.revision)fail(409,'Alguém alterou o tema. Actualiza a página.');
   const next=branding({...input,revision:previous.revision+1});
   tx.set(design,next);
   audit(tx,db,req.user,'appearance.changed',{previous,next});
   return next;
  });
  res.json(result);
 });
 app.post('/api/admin/businesses/:uid/pause',admin,async(req,res)=>{
  const target=safeId(req.params.uid),body=req.body;
  if(isPlatformAdmin(config,target))fail(403,'Não podes suspender uma conta administrativa.');
  if(!fields(body,['paused','revision','reason']) || typeof body.paused!=='boolean' ||
   !Number.isSafeInteger(body.revision) || typeof body.reason!=='string' || body.reason.trim().length<3 ||
   body.reason.length>180)fail(400,'Indica o motivo da alteração.');
  await db.runTransaction(async tx=>{
   const ref=store.business(target),doc=await tx.get(ref);
   if(!doc.exists)fail(404,'A loja não existe.');
   const business=doc.data(),subscription=business.subscription || {};
   if(business.accountStatus || (subscription.revision || 0)!==body.revision || Boolean(business.accessPaused)===body.paused)
    fail(409,'O acesso mudou entretanto. Actualiza a lista.');
   if(!body.paused && subscription.status==='suspended')fail(409,'Para voltar a activar o plano, define a validade em Gerir acesso.');
   tx.update(ref,{accessPaused:body.paused,subscription:{...subscription,revision:body.revision+1}});
   audit(tx,db,req.user,body.paused?'access.paused':'access.resumed',{targetUid:target,reason:body.reason.trim()});
  });
  res.json({ok:true});
 });
 app.get('/api/admin/promotions',admin,async(req,res)=>{
  const result=await page(db.collection('platformPromotions'),code=>couponRef(db,code),pageOptions(req.query));
  res.json({offers:result.docs.map(doc=>doc.data()),after:result.after});
 });
 app.post('/api/admin/promotions',admin,async(req,res)=>{
  const offer=validatePromotion(req.body),ref=couponRef(db,offer.code);
  await db.runTransaction(async tx=>{
   if((await tx.get(ref)).exists)fail(409,'Este código já existe. Escolhe outro.');
   tx.create(ref,offer);
   audit(tx,db,req.user,'promotion.created',{next:offer});
  });
  res.json(offer);
 });
 app.post('/api/admin/promotions/:code/state',admin,async(req,res)=>{
  const {code}=req.params,body=req.body;
  if(!codePattern.test(code) || !fields(body,['enabled','revision']) || !Number.isInteger(body.revision) || typeof body.enabled!=='boolean')fail(400,'Cupão inválido.');
  const ref=couponRef(db,code);
  await db.runTransaction(async tx=>{
   const old=(await tx.get(ref)).data();
   if(!old || old.revision!==body.revision)fail(409,'Actualiza a lista de cupões.');
   const next={enabled:body.enabled,revision:body.revision+1};
   tx.update(ref,next);
   audit(tx,db,req.user,'promotion.changed',{next:{code,...next}});
  });
  res.json({ok:true});
 });
 // A receipt is a paid activation. Trials, suspensions and free grants never count as sales.
 app.get('/api/admin/receipts',admin,async(req,res)=>{
  const result=await page(db.collection('platformAudit').where('action','==','subscription.changed'),id=>db.doc('platformAudit/'+id),pageOptions({...req.query,limit:100}));
  const receipts=[];
  for(const doc of result.docs){
   const {at,targetUid,action,next}=doc.data();
   if(action!=='subscription.changed' || next?.status!=='active' || !(next.amount>0) || next.method==='manual')continue;
   receipts.push({at,uid:targetUid,method:next.method,amount:next.amount,coupon:next.coupon || null,plan:next.planId});
  }
  res.json({receipts,after:result.after});
 });
}
