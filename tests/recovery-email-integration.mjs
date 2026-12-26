// Só emuladores locais. O código alternativo chega a uma caixa de teste em memória.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {createStore} from '../server/store.mjs';
import {createApp} from '../server/app.mjs';
import {recoveryRef} from '../server/recovery-email.mjs';

process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
const app=initializeApp({projectId:'demo-painel'},'recovery-auth');
const dataApp=initializeApp({projectId:'demo-painel-recovery'},'recovery-store');
const db=getFirestore(dataApp),store=createStore(db),auth=getAuth(app);
const users=[],inbox=[];
const password=randomBytes(16).toString('hex');
const address=name=>name+'@loja-'+randomBytes(3).toString('hex')+'.test';
const config={emulators:true,projectId:'demo-painel',webApiKey:'demo-key',authDomain:'demo-painel.firebaseapp.com',baseUrl:'http://127.0.0.1',
 recoveryMailer:{key:randomBytes(32).toString('hex'),send:async(to,code,purpose)=>{inbox.push({to,code,purpose});}}};
const server=createApp({store,auth,config,providers:{},sync:{}}).listen(0,'127.0.0.1');

async function firebase(action,body,status=200){
 const res=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'+action+'?key=demo-key',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal(res.status,status,action);
 return res.json();
}
async function account(name,emailVerified=true){
 const user=await auth.createUser({email:address(name),password,emailVerified});
 users.push(user.uid);
 return firebase('signInWithPassword',{email:user.email,password,returnSecureToken:true});
}
async function call(user,path,body,status=200){
 const res=await fetch('http://127.0.0.1:'+server.address().port+'/api'+path,{
  method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(user?{Authorization:'Bearer '+user.idToken}:{})},
  body:body?JSON.stringify(body):undefined});
 assert.equal(res.status,status,path+' devolveu '+res.status);
 if(status===200)assert.equal(res.headers.get('cache-control'),'no-store');
 return res.json();
}
function takeCode(to,purpose){
 assert.equal(inbox.length,1);
 const mail=inbox.shift();
 assert.equal(mail.purpose,purpose);
 assert.equal(mail.to,to);
 assert.match(mail.code,/^\d{8}$/);
 return mail.code;
}
const start=(user,email,revision,status)=>call(user,'/account/recovery/start',{email,revision},status);
const confirm=(user,code,revision,status)=>call(user,'/account/recovery/confirm',{code,revision},status);
const request=pair=>call(null,'/recovery/request',pair);
const verify=(pair,code,status)=>call(null,'/recovery/verify',{...pair,code},status);
const wrong=code=>code==='11111111'?'22222222':'11111111';

// Comunicar os códigos apenas pelo canal privado de entrada do teste.
// Simula um segundo servidor, sem partilhar os limites por IP do teste da API.
async function browserTest(){
 const user=await account('ana'),alternate='reserva@example.test';
 await store.ensureBusiness(user.localId,user.email);
 await store.business(user.localId).update({businessName:'Casa Matola'});
 let child;
 const mailer={key:config.recoveryMailer.key,async send(to,code,purpose){
  assert.equal(to,alternate);
  child.stdin.write(JSON.stringify({purpose,code})+'\n');
 }};
 const web=createApp({store,auth,config:{...config,recoveryMailer:mailer},providers:{},sync:{}}).listen(0,'127.0.0.1');
 try{
  await new Promise(resolve=>web.once('listening',resolve));
  const fixture={url:'http://127.0.0.1:'+web.address().port,email:user.email,alternate,password,newPassword:randomBytes(16).toString('hex')};
  child=spawn('python',['tests/browser-alternate-email.py'],{
   env:{...process.env,ALTERNATE_FIXTURE:JSON.stringify(fixture)},stdio:['pipe','inherit','inherit']});
  const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});
  assert.equal(code,0);
  const saved=(await recoveryRef(store,user.localId).get()).data();
  assert.ok(saved && !saved.alternate && !saved.pair && !saved.reset);
 }finally{web.close();}
}

try{
 await new Promise(resolve=>server.once('listening',resolve));
 const owner=await account('loja'),other=await account('outra'),unverified=await account('pendente',false);
 const email=owner.email,alternate=address('reserva'),pair={email,alternate};
 const ref=recoveryRef(store,owner.localId);
 await call(null,'/account/recovery',null,401);
 await start(unverified,alternate,0,401);
 await start(owner,email.toUpperCase(),0,400);
 await start(owner,'invalido',0,400);
 await call(other,'/account/recovery/start',{email:alternate,revision:0,uid:owner.localId},400);
 assert.equal(inbox.length,0);

 const pending=await start(owner,' '+alternate.toUpperCase()+' ',0);
 assert.deepEqual(pending,{available:true,email:null,pending:alternate,revision:1});
 const setup=takeCode(alternate,'setup');
 const stored=(await ref.get()).data().setup;
 assert.ok(stored.digest && !Object.hasOwn(stored,'code'));
 assert.equal((await call(owner,'/account/export')).profile.recoveryEmail,undefined);
 assert.deepEqual(await call(other,'/account/recovery?uid='+owner.localId),{available:true,email:null,pending:null,revision:0});
 await confirm(other,setup,0,400);
 await confirm(owner,setup,0,409);
 await start(owner,alternate,1,429);
 const neutral=await request(pair);
 assert.deepEqual(neutral,{ok:true});
 await verify(pair,setup,400);
 assert.equal(inbox.length,0);
 await confirm(owner,wrong(setup),1,400);
 assert.deepEqual(await confirm(owner,setup,1),{available:true,email:alternate,pending:null,revision:2});
 await confirm(owner,setup,1,409);
 assert.equal((await call(owner,'/account/export')).profile.recoveryEmail,alternate);
 assert.equal((await call(other,'/account/export')).profile.recoveryEmail,undefined);

 // O mesmo resultado público é devolvido para um par errado ou limitado.
 assert.deepEqual(await request({email:other.email,alternate}),neutral);
 assert.equal(inbox.length,0);
 assert.deepEqual(await request(pair),neutral);
 const reset=takeCode(alternate,'reset');
 assert.deepEqual(await request(pair),neutral);
 assert.equal(inbox.length,0);
 await verify(pair,wrong(reset),400);
 await verify({email:other.email,alternate},reset,400);
 const {oobCode}=await verify(pair,reset);
 assert.ok(oobCode);
 await verify(pair,reset,400);
 const newPassword=randomBytes(16).toString('hex');
 await firebase('resetPassword',{oobCode,newPassword});
 await firebase('resetPassword',{oobCode,newPassword},400);
 await firebase('signInWithPassword',{email,password,returnSecureToken:true},400);
 const reconnected=await firebase('signInWithPassword',{email,password:newPassword,returnSecureToken:true});
 assert.equal(reconnected.localId,owner.localId);
 assert.equal((await call(reconnected,'/account/recovery')).email,alternate);

 // Simular a passagem dos intervalos de reenvio sem atrasar os testes.
 await ref.update({setupTimes:[],resetTimes:[]});
 const next=address('nova'),replacement={email,alternate:next};
 const replacing=await start(reconnected,next,2);
 assert.equal(replacing.email,alternate);
 const replacementCode=takeCode(next,'setup');
 assert.deepEqual(await request(replacement),neutral);
 assert.equal(inbox.length,0);
 await request(pair);
 const previous=takeCode(alternate,'reset');
 assert.equal((await confirm(reconnected,replacementCode,3)).email,next);
 await verify(pair,previous,400);
 await request(pair);
 assert.equal(inbox.length,0);
 await request(replacement);
 const revoked=takeCode(next,'reset');
 await call(reconnected,'/account/recovery/remove',{revision:2},409);
 assert.equal((await call(reconnected,'/account/recovery/remove',{revision:4})).email,null);
 await verify(replacement,revoked,400);
 await request(replacement);
 assert.equal(inbox.length,0);
 assert.equal((await call(reconnected,'/account/export')).profile.recoveryEmail,undefined);

 // Cinco tentativas falhadas invalidam o código mesmo dentro dos dez minutos.
 const refOther=recoveryRef(store,other.localId);
 await start(other,alternate,0);
 const challenge=takeCode(alternate,'setup');
 for(let i=0;i<5;i++)await confirm(other,wrong(challenge),1,400);
 await confirm(other,challenge,1,400);
 assert.equal((await call(other,'/account/recovery')).pending,null);
 await refOther.update({setupTimes:[]});
 await start(other,alternate,1);
 const expired=takeCode(alternate,'setup');
 const setupData=(await refOther.get()).data().setup;
 await refOther.update({setup:{...setupData,expires:Date.now()-1000}});
 await confirm(other,expired,2,400);
 await refOther.update({setupTimes:Array.from({length:5},(_,i)=>Date.now()-(i+2)*60000)});
 await start(other,alternate,2,429);
 assert.equal(inbox.length,0);

 await ref.update({setupTimes:[]});
 await start(reconnected,next,5);
 await confirm(reconnected,takeCode(next,'setup'),6);
 let job=await call(reconnected,'/account/closure',{action:'start',confirmation:'ELIMINAR'});
 await request(replacement);
 assert.equal(inbox.length,0);
 for(let i=0;i<20 && !job.done;i++)job=await call(reconnected,'/account/closure',{action:'step'});
 assert.ok(job.done);
 assert.equal((await ref.get()).exists,false);
 assert.equal((await refOther.get()).exists,true);
 await browserTest();
 console.log('PASS: email alternativo confirmado, isolamento, limites, redefinição no Firebase, substituição, remoção e encerramento.');
}finally{
 server.close();
 for(const uid of users){
  await recoveryRef(store,uid).delete();
  await db.doc('accountClosures/'+uid).delete();
  await store.business(uid).delete();
  await auth.deleteUser(uid);
 }
 await Promise.all([deleteApp(app),deleteApp(dataApp)]);
}
