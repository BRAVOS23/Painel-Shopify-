// Uses only demo projects in the local emulators. No email leaves the emulator.
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createStore} from '../server/store.mjs';
import {createApp} from '../server/app.mjs';
import {photoRef} from '../server/profile.mjs';

process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
const app=initializeApp({projectId:'demo-painel'},'profile-auth');
const dataApp=initializeApp({projectId:'demo-painel-profile'},'profile-store');
const db=getFirestore(dataApp),store=createStore(db),auth=getAuth(app);
const users=[],password=randomBytes(16).toString('hex');
const emulator='http://127.0.0.1:9099';
async function authRequest(action,body){
 const response=await fetch(emulator+'/identitytoolkit.googleapis.com/v1/accounts:'+action+'?key=demo-key',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal(response.status,200);
 return response.json();
}
const config={emulators:true,projectId:'demo-painel',webApiKey:'demo-key',authDomain:'demo-painel.firebaseapp.com',baseUrl:'http://127.0.0.1'};
const server=createApp({store,auth,config,providers:{},sync:{}}).listen(0,'127.0.0.1');
try{
 await new Promise(resolve=>server.once('listening',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 const path='/account/photo';
 const call=(user,body,route=path)=>fetch(url+'/api'+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(user?{Authorization:'Bearer '+user.idToken}:{})},body:body?JSON.stringify(body):undefined});
 for(const name of ['perfil','outra']){
  const email=name+'-'+randomBytes(4).toString('hex')+'@example.test';
  users.push(await authRequest('signUp',{email,password,returnSecureToken:true}));
 }
 const [owner,other]=users;
 await auth.updateUser(owner.localId,{emailVerified:true});
 assert.equal((await call(null)).status,401);
 const fixture={owner:owner.email,other:other.email,url,password};
 const child=spawn('python',['tests/browser-profile.py'],{env:{...process.env,PROFILE_FIXTURE:JSON.stringify(fixture)},stdio:'inherit'});
 const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});
 assert.equal(code,0);
 const res=await call(owner),{photo,revision}=await res.json();
 assert.equal(res.headers.get('cache-control'),'no-store');
 assert(photo?.startsWith('data:image/jpeg;base64,'));
 assert.equal(revision,4);
 assert.equal((await (await call(owner,null,'/account/export')).json()).profile.photo,photo);
 assert.equal((await (await call(other,null,path+'?uid='+owner.localId)).json()).photo,null);
 assert.equal((await call(other,{photo,revision:0,uid:owner.localId})).status,400);
 assert.equal((await call(owner,{revision:1,photo:null})).status,409);
 for(const invalid of ['https://example.test/file','data:image/jpeg;base64,AAAA','data:image/jpeg;base64,'+'A'.repeat(65540),'data:image/svg+xml;base64,PHN2Zz4=',photo.slice(0,-8)]){
  assert.equal((await call(owner,{revision,photo:invalid})).status,400);
 }
 await store.business(other.localId).update({accessPaused:true});
 assert.equal((await call(other,{revision:0,photo})).status,402);
 const {oobCodes}=await (await fetch(emulator+'/emulator/v1/projects/demo-painel/oobCodes')).json();
 const reset=oobCodes.filter(code=>code.requestType==='PASSWORD_RESET' && code.email===owner.email).at(-1);
 assert.ok(reset?.oobCode);
 const newPassword=randomBytes(16).toString('hex');
 await authRequest('resetPassword',{oobCode:reset.oobCode,newPassword});
 const changed=await authRequest('signInWithPassword',{email:owner.email,password:newPassword,returnSecureToken:true});
 assert.equal(changed.localId,owner.localId);
 owner.idToken=changed.idToken;
 const contact=store.business(owner.localId);
 const draft=(await db.doc('recoveryEmails/'+owner.localId).get()).data();
 assert.equal(draft.draft.email,'reserva@example.test');
 assert(!draft.alternate && !draft.pair && !draft.setup);
 assert.equal((await call(owner,{email:owner.email,alternate:draft.draft.email},'/recovery/request')).status,503);
 assert.equal((await (await call(owner,null,'/account/export')).json()).profile.pendingRecoveryEmail,draft.draft.email);
 assert((await photoRef(contact).get()).exists);
 let job=await (await call(owner,{action:'start',confirmation:'ELIMINAR'},'/account/closure')).json();
 for(let i=0;i<20 && !job.done;i++)job=await (await call(owner,{action:'step'},'/account/closure')).json();
 assert(job.done);
 assert.equal((await photoRef(contact).get()).exists,false);
 assert.equal((await db.doc('recoveryEmails/'+owner.localId).get()).exists,false);
 console.log('PASS: perfil, enquadramento, substituição, remoção, isolamento, encerramento e redefinição de palavra-passe no emulador.');
}finally{
 server.close();
 for(const user of users){
  const ref=store.business(user.localId);
  await photoRef(ref).delete();
  await db.doc('recoveryEmails/'+user.localId).delete();
  await db.doc('accountClosures/'+user.localId).delete();
  await ref.delete();
  await auth.deleteUser(user.localId);
 }
 await Promise.all([deleteApp(app),deleteApp(dataApp)]);
}
