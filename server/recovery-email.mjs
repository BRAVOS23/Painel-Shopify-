import {createHash,createHmac,randomBytes,randomInt} from 'node:crypto';
import {sameSignature} from './security.mjs';
import {emailAddress} from './recovery-mail.mjs';
import {passwordLink} from './password-link.mjs';

// Separate from store data, API lists, activity logs and importable backups.
// At most one active address, one pending replacement and one reset per account.
export const recoveryRef=(store,uid)=>store.db.doc('recoveryEmails/'+uid);
const pairKey=(primary,alternate)=>createHash('sha256').update(JSON.stringify([primary,alternate])).digest('hex');
const invalid='O código não é válido ou expirou. Confirma os dados ou pede um novo código.';
const unavailable='O envio para o email alternativo está indisponível. Podes usar o email principal.';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
function fields(body,names){
 if(!body || typeof body!=='object' || Array.isArray(body) || Object.keys(body).length!==names.length ||
    names.some(name=>!Object.hasOwn(body,name)))fail(400,'Confirma os dados do pedido.');
}
function checkOwner(snapshot,uid){
 const account=snapshot.data();
 if(account?.ownerId!==uid || account.accountStatus)fail(423,'Conta indisponível.');
}
function requireRecent(user){
 const age=Date.now()/1000-user.auth_time;
 if(!user.email_verified || !emailAddress(user.email) || !Number.isFinite(age) || age< -5 || age>=300 ||
    user.firebase?.sign_in_provider!=='password')fail(401,'Confirma novamente a tua palavra-passe.');
}
function limited(times,now){
 const recent=(times || []).filter(t=>now-t<3600000);
 if(recent.length>=5 || now-recent.at(-1)<60000)return null;
 return [...recent,now];
}
function proof(key,uid,purpose,salt,code){
 return createHmac('sha256',key).update(JSON.stringify(['recovery-v1',uid,purpose,salt,code])).digest('hex');
}
function challenge(mailer,uid,purpose,now){
 const code=String(randomInt(10000000,100000000)),salt=randomBytes(16).toString('hex');
 return {code,item:{salt,digest:proof(mailer.key,uid,purpose,salt,code),expires:now+600000,remaining:5}};
}
function consume(tx,ref,data,purpose,code,mailer){
 const item=data?.[purpose];
 if(!item || item.expires<=Date.now() || !item.remaining)return false;
 if(!sameSignature(proof(mailer.key,ref.id,purpose,item.salt,code),item.digest)){
  tx.update(ref,{[purpose]:item.remaining>1?{...item,remaining:item.remaining-1}:null});
  return false;
 }
 if(purpose==='reset')tx.update(ref,{reset:null});
 return true;
}
function state(data,primary,mailer){
 return {available:Boolean(mailer),revision:data?.revision || 0,
  ...(data?.draft?.primary===primary?{draft:data.draft.email}:{}),
  email:data?.primary===primary?data.alternate || null:null,
  pending:data?.setup?.primary===primary && data.setup.expires>Date.now()?data.setup.email:null};
}
function requireRevision(data,revision){
 if((data?.revision || 0)!==revision)fail(409,'A configuração mudou. Fecha e volta a abrir a recuperação de acesso.');
}
const codeValid=code=>typeof code==='string' && /^[0-9]{8}$/.test(code);
export function installAccountRecovery(app,{store,config}){
 const mailer=config.recoveryMailer;
 app.get('/api/account/recovery',async(req,res)=>{
  const doc=await recoveryRef(store,req.user.uid).get();
  res.json(state(doc.data(),emailAddress(req.user.email),mailer));
 });
 app.post('/api/account/recovery/start',async(req,res)=>{
  fields(req.body,['email','revision']);
  requireRecent(req.user);
  const {uid}=req.user,primary=emailAddress(req.user.email),email=emailAddress(req.body.email);
  if(!email || email===primary)fail(400,'Indica um email diferente do principal.');
  const ref=recoveryRef(store,uid),now=Date.now();
  const verification=mailer?challenge(mailer,uid,'setup',now):null;
  const saved=await store.db.runTransaction(async tx=>{
   const [owner,doc]=await tx.getAll(store.business(uid),ref),data=doc.data() || {};
   checkOwner(owner,uid);
   requireRevision(data,req.body.revision);
   if(data.alternate===email && data.primary===primary)fail(400,'Este email já está confirmado.');
   // A draft has no lookup key and cannot be used for recovery. An existing
   // verified address stays in force until its replacement is confirmed.
   if(!verification){
    const next={...data,revision:req.body.revision+1,draft:{email,primary},setup:null};
    tx.set(ref,next);
    return next;
   }
   const setupTimes=limited(data.setupTimes,now);
   if(!setupTimes)fail(429,'Aguarda um minuto entre pedidos. Podes pedir até cinco códigos por hora.');
   const next={...data,revision:req.body.revision+1,setupTimes,draft:null,setup:{...verification.item,email,primary}};
   tx.set(ref,next);
   return next;
  });
  if(!verification)return res.json(state(saved,primary,mailer));
  const {code,item}=verification;
  try{await mailer.send(email,code,'setup');}
  catch{
   await store.db.runTransaction(async tx=>{
    const data=(await tx.get(ref)).data();
    if(data?.setup?.salt===item.salt)tx.update(ref,{setup:null,draft:{email,primary}});
   });
   fail(503,'Não foi possível enviar o código. Volta a abrir esta opção e tenta novamente mais tarde.');
  }
  res.json(state(saved,primary,mailer));
 });
 app.post('/api/account/recovery/confirm',async(req,res)=>{
  fields(req.body,['code','revision']);
  if(!mailer)fail(503,unavailable);
  const {uid}=req.user,primary=emailAddress(req.user.email),ref=recoveryRef(store,uid);
  if(!codeValid(req.body.code) || !req.user.email_verified)fail(400,invalid);
  const saved=await store.db.runTransaction(async tx=>{
   const [owner,doc]=await tx.getAll(store.business(uid),ref),data=doc.data();
   checkOwner(owner,uid);
   requireRevision(data,req.body.revision);
   if(data?.setup?.primary!==primary || !consume(tx,ref,data,'setup',req.body.code,mailer))return null;
   const alternate=data.setup.email;
   const next={primary,alternate,pair:pairKey(primary,alternate),verifiedAt:new Date().toISOString(),
    revision:data.revision+1,setupTimes:data.setupTimes};
   tx.set(ref,next);
   return next;
  });
  if(!saved)fail(400,invalid);
  res.json(state(saved,primary,mailer));
 });
 app.post('/api/account/recovery/remove',async(req,res)=>{
  fields(req.body,['revision']);
  requireRecent(req.user);
  const {uid}=req.user,ref=recoveryRef(store,uid);
  const next=await store.db.runTransaction(async tx=>{
   const [owner,doc]=await tx.getAll(store.business(uid),ref),data=doc.data();
   checkOwner(owner,uid);
   requireRevision(data,req.body.revision);
   const cleared={revision:req.body.revision+1,setupTimes:data?.setupTimes || []};
   tx.set(ref,cleared);
   return cleared;
  });
  res.json(state(next,emailAddress(req.user.email),mailer));
 });
}

// Public requests require the exact pair. Never disclose a match or the destination.
// The per-address quotas live in Firestore, even across different Worker instances.
export function installPublicRecovery(app,{store,config,auth,limits}){
 const mailer=config.recoveryMailer;
 function validate(req,res,verify){
  res.set('Cache-Control','no-store');
  if(!mailer)fail(503,unavailable);
  if(!/^application\/json(?:;|$)/i.test(req.get('Content-Type') || ''))fail(415,'Formato inválido.');
  fields(req.body,verify?['email','alternate','code']:['email','alternate']);
  const primary=emailAddress(req.body.email),alternate=emailAddress(req.body.alternate);
  if(!primary || !alternate || primary===alternate)fail(400,'Indica o email principal e um email alternativo diferente.');
  if(verify && !codeValid(req.body.code))fail(400,invalid);
  const key='recovery:'+ (req.request?.headers.get('CF-Connecting-IP') || req.ip || 'local');
  const now=Date.now(),hit=limits.get(key);
  if(hit && now-hit.start<60000){
   if(++hit.count>20)fail(429,'Aguarda um minuto antes de tentares novamente.');
  }else{
   if(limits.size>=10000)for(const [id,value] of limits)if(now-value.start>=60000)limits.delete(id);
   if(limits.size>=10000)fail(429,'Tenta novamente daqui a pouco.');
   limits.set(key,{start:now,count:1});
  }
  return {pair:pairKey(primary,alternate),primary,alternate};
 }
 async function find(pair){
  const matches=await store.db.collection('recoveryEmails').where('pair','==',pair).limit(2).get();
  return matches.size===1?matches.docs[0].ref:null;
 }
 async function withMatch(pair,primary,alternate,run){
  const ref=await find(pair);
  if(!ref)return null;
  return store.db.runTransaction(async tx=>{
   const [owner,doc]=await tx.getAll(store.business(ref.id),ref);
   const account=owner.data(),data=doc.data();
   if(account?.ownerId!==ref.id || account.accountStatus || data?.pair!==pair ||
      data.primary!==primary || data.alternate!==alternate)return null;
   return run(tx,ref,data);
  });
 }
 async function sendCode({pair,primary,alternate}){
  const code=await withMatch(pair,primary,alternate,(tx,ref,data)=>{
   const now=Date.now(),resetTimes=limited(data.resetTimes,now);
   if(!resetTimes)return null;
   const {item,code}=challenge(mailer,ref.id,'reset',now);
   tx.update(ref,{reset:item,resetTimes});
   return code;
  });
  if(code)await mailer.send(alternate,code,'reset');
 }
 app.post('/api/recovery/request',async(req,res)=>{
  const pair=validate(req,res,false);
  // Respond independently of whether the pair matched or a message was sent.
  const delivery=sendCode(pair).catch(()=>console.error('Falha no envio do código de recuperação.'));
  if(config.waitUntil)config.waitUntil(delivery);
  else if(config.emulators)await delivery;
  res.json({ok:true});
 });
 app.post('/api/recovery/verify',async(req,res)=>{
  const {pair,primary,alternate}=validate(req,res,true);
  const verified=await withMatch(pair,primary,alternate,(tx,ref,data)=>
   consume(tx,ref,data,'reset',req.body.code,mailer)?{uid:ref.id,revision:data.revision}:null);
  if(!verified)fail(400,invalid);
  // Only after spending the code, obtain a single-use Firebase reset challenge.
  try{
   const link=await passwordLink(auth,verified.uid,primary);
   const current=(await recoveryRef(store,verified.uid).get()).data();
   if(current?.pair!==pair || current.revision!==verified.revision)throw new Error();
   const oobCode=new URL(link).searchParams.get('oobCode');
   if(!oobCode)throw new Error();
   res.json({oobCode});
  }catch{fail(503,'Não foi possível iniciar a redefinição. Pede um novo código ou usa o email principal.');}
 });
}
