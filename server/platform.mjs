import {createHash,randomUUID} from 'node:crypto';
import {assertWritable,PLAN_CATALOG,accountAccess,subscriptionChange,LEGAL_VERSION} from './access.mjs';
import {isPlatformAdmin} from './roles.mjs';
import {installOperations,redeem} from './operations.mjs';
import {safeId} from './security.mjs';
import {page,pageOptions} from './paging.mjs';
const uid=value=>safeId(value);
export function installPlatformRoutes(app,{store,config}){
 app.post('/api/delivery-policy',async(req,res)=>{assertWritable(req.business,config);const body=req.body;if(!body || typeof body!=='object' || Array.isArray(body) || Object.keys(body).some(key=>!['enabled','amount','revision'].includes(key)) || typeof body.enabled!=='boolean' || !Number.isFinite(body.amount) || body.amount<0 || body.amount>1000000 || Math.abs(body.amount*100-Math.round(body.amount*100))>0.000001 || (!Number.isSafeInteger(body.revision) || body.revision<0))throw Object.assign(new Error('Indica uma taxa válida em MT, com até duas casas decimais.'),{status:400});let policy;await store.db.runTransaction(async tx=>{const ref=store.business(req.user.uid),snap=await tx.get(ref);assertWritable(snap.data(),config);const old=snap.data().deliveryPolicy || {};if((old.revision || 0)!==body.revision)throw Object.assign(new Error('A taxa mudou noutro aparelho. Atualiza antes de guardar.'),{status:409});policy={enabled:body.enabled,amount:body.amount,revision:body.revision+1,updatedAt:new Date().toISOString()};tx.update(ref,{deliveryPolicy:policy,dataVersion:(snap.data().dataVersion || 0)+1});});res.json({policy});
 });
 const isAdmin=req=>isPlatformAdmin(config,req.user.uid);
 const canDiagnose=req=>isAdmin(req) || Boolean(config.supportUids?.includes(req.user.uid));
 const diagnostics=(req,_res,next)=>{
  if(!canDiagnose(req))throw Object.assign(new Error('Acesso reservado à equipa técnica.'),{status:403});
  next();
 };
 const admin=(req,_res,next)=>{if(!isAdmin(req))throw Object.assign(new Error('Acesso reservado à administração.'),{status:403});next();};
 installOperations(app,{store,config,admin});
 app.get('/api/account',async(req,res)=>res.json({uid:req.user.uid,email:req.user.email,hasPhoto:req.business.hasPhoto===true,photoRevision:req.business.photoRevision || 0,businessName:req.business.businessName || '',deliveryPolicy:req.business.deliveryPolicy || null,access:accountAccess(req.business,config),admin:isAdmin(req),canDiagnose:canDiagnose(req),activationPending:req.business.activationRequestStatus==='pending',plans:PLAN_CATALOG,pricingConfigured:false,supportEmail:config.supportEmail || null,legalApproved:config.legalApproved===true,legalVersion:LEGAL_VERSION,activationRequestedAt:req.business.activationRequestedAt || null,accountStatus:req.business.accountStatus || null}));
 app.post('/api/account/business',async(req,res)=>{
  const name=req.body?.name;
  if(typeof name!=='string' || !name.trim() || name.length>80 || Object.keys(req.body).length!==1)
   throw Object.assign(new Error('Indica o nome do negócio, até 80 caracteres.'),{status:400});
  const ref=store.business(req.user.uid);
  await store.db.runTransaction(async tx=>{
   const current=(await tx.get(ref)).data();
   assertWritable(current,config);
   tx.update(ref,{businessName:name.trim()});
  });
  res.json({businessName:name.trim()});
 });
 app.post('/api/account/access-request',async(req,res)=>{
  await store.db.runTransaction(async tx=>{const ref=store.business(req.user.uid),snap=await tx.get(ref);if(snap.data().activationRequestStatus==='pending')return;tx.update(ref,{activationRequestedAt:new Date().toISOString(),activationRequestStatus:'pending'});});res.json({ok:true,message:'Pedido de ativação guardado para a administração. Não foi efetuada nenhuma cobrança.'});
 });
 app.get('/api/admin/businesses',admin,async(req,res)=>{
  const options=pageOptions({...req.query,limit:req.query.limit || 10});if(options.limit>10)throw Object.assign(new Error('Máximo de 10 negócios por página.'),{status:400});
  const result=await page(store.db.collection('businesses'),id=>store.business(id),options);
  res.json({businesses:result.docs.map(doc=>{const value=doc.data();return {uid:doc.id,businessName:value.businessName || '',email:value.email || null,createdAt:value.createdAt || null,accountStatus:value.accountStatus || null,activationRequestStatus:value.activationRequestStatus || null,activationRequestedAt:value.activationRequestedAt || null,access:accountAccess(value,config),paused:value.accessPaused===true,requiresNewPlan:value.subscription?.status==='suspended',protected:isPlatformAdmin(config,doc.id),usage:value.usage || null};}),after:result.after});
 });
 app.post('/api/admin/businesses/:uid/subscription',admin,async(req,res)=>{
  const target=uid(req.params.uid),change=subscriptionChange(req.body),at=new Date().toISOString(),hash=createHash('sha256').update(JSON.stringify(change)).digest('hex');
  const log=store.db.doc('platformAudit/'+createHash('sha256').update(req.user.uid+':'+req.body.requestId).digest('hex'));
  const result=await store.db.runTransaction(async tx=>{
   const previousLog=await tx.get(log);if(previousLog.exists){if(previousLog.data().requestHash!==hash || previousLog.data().targetUid!==target)throw Object.assign(new Error('Esta referência de operação já foi utilizada.'),{status:409});return {replayed:true};}
   const ref=store.business(target),snap=await tx.get(ref);if(!snap.exists)throw Object.assign(new Error('Negócio não encontrado.'),{status:404});if(snap.data().accountStatus)throw Object.assign(new Error('Não é possível ativar uma conta em encerramento.'),{status:409});
   const previous=snap.data().subscription || {};if((previous.revision || 0)!==req.body.revision)throw Object.assign(new Error('O plano mudou entretanto. Atualiza a lista antes de guardar.'),{status:409});
   if(change.status==='suspended' && isPlatformAdmin(config,target))throw Object.assign(new Error('Não podes suspender uma conta administrativa.'),{status:403});
   let receipt;
   if(change.method==='paypal'){
    // Uma transacção só pode activar um negócio. O índice global não guarda dados da conta.
    const id=createHash('sha256').update('paypal:'+change.reference).digest('hex');
    receipt=store.db.doc('paymentReceipts/'+id);
    if((await tx.get(receipt)).exists)throw Object.assign(new Error('Esta transacção PayPal já foi registada.'),{status:409});
   }
   if(change.coupon)await redeem(tx,store.db,change,target,at);
   if(receipt)tx.create(receipt,{used:true});
   const subscription={...change,revision:req.body.revision+1,updatedAt:at,updatedBy:req.user.uid,paymentVerification:'manual_by_admin'};
   tx.update(ref,{subscription,accessPaused:change.status==='suspended',activationRequestStatus:'resolved'});tx.create(log,{action:'subscription.changed',actorId:req.user.uid,targetUid:target,at,requestHash:hash,previous:{planId:previous.planId || null,status:previous.status || null,expiresAt:previous.expiresAt || null},next:change});return {subscription};
  });res.json({ok:true,...result});
 });
 app.get('/api/admin/audit',admin,async(req,res)=>{
  const result=await page(store.db.collection('platformAudit'),id=>store.db.doc('platformAudit/'+id),pageOptions({...req.query,limit:req.query.limit || 20}));
  res.json({events:result.docs.map(doc=>({id:doc.id,...doc.data()})),after:result.after});
 });
 app.get('/api/admin/businesses/:uid/health',diagnostics,async(req,res)=>{
  const target=uid(req.params.uid),exists=await store.business(target).get();if(!exists.exists)throw Object.assign(new Error('Negócio não encontrado.'),{status:404});
  const [shop,meta]=await Promise.all(['shopify','meta'].map(provider=>store.connection(target,provider).get()));
  // Apenas sinais operacionais. Erros dos fornecedores podem incluir dados privados.
  function summary(doc){
   const info=doc.data();
   return {connected:doc.exists,lastSync:info?.lastSync || null,
    pending:Boolean(info?.progress),failed:Boolean(info?.lastError || info?.catalogLastError)};
  }
  await store.db.doc('platformAudit/'+randomUUID()).create({
   action:'integrations.checked',actorId:req.user.uid,targetUid:target,at:new Date().toISOString()
  });
  res.json({shopify:summary(shop),meta:summary(meta),access:accountAccess(exists.data(),config).status});
 });
 app.get('/api/admin/health',admin,async(_req,res)=>res.json({mode:config.requireSubscription?'commercial':'pilot',billingAutomated:false,pricingConfigured:false,baseUrl:config.baseUrl || '',adminConfigured:Boolean(config.adminUids?.length || config.ownerFingerprint),legalApproved:config.legalApproved===true,supportConfigured:Boolean(config.supportEmail),recoveryConfigured:Boolean(config.recoveryMailer),firebaseConfigured:Boolean(config.projectId),shopifyConfigured:Boolean(config.shopifyId && config.shopifySecret && config.encryptionKey),metaConfigured:Boolean(config.metaId && config.metaSecret && config.encryptionKey)}));
}
