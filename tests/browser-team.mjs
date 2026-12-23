import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {randomBytes,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createStore} from '../server/store.mjs';
import {createApp} from '../server/app.mjs';

process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
const app=initializeApp({projectId:'demo-painel'},'staff-auth');
const dataApp=initializeApp({projectId:'demo-painel-staff'},'staff-data');
const db=getFirestore(dataApp),store=createStore(db),auth=getAuth(app);
const users=[],password=randomBytes(16).toString('hex'),reference='P'+randomBytes(8).toString('hex').toUpperCase();
let server;
try{
 const expire=days=>new Date(Date.now()+days*86400000).toISOString();
 const names=['Gestão do painel','Apoio técnico','Casa Matola','Mercado do Índico','Bazar da Beira','Loja Nampula'];
 const ids=['gestao','apoio','matola','indico','beira','nampula'];
 for(const [i,businessName] of names.entries()){
  const user=await auth.createUser({email:ids[i]+'-'+randomBytes(3).toString('hex')+'@example.test',password});
  users.push(user);
  await store.ensureBusiness(user.uid,user.email);
  const subscription={status:i===5?'trial':'active',planId:i===3?'business':'standard',expiresAt:expire(i===4?-1:30),revision:1};
  await store.business(user.uid).update({businessName,...(i===2?{activationRequestStatus:'pending'}:{subscription})});
 }
 const [admin,support,customer]=users;
 const config={emulators:true,projectId:'demo-painel',webApiKey:'demo-key',authDomain:'demo-painel.firebaseapp.com',
  baseUrl:'http://127.0.0.1',adminUids:[admin.uid],supportUids:[support.uid],requireSubscription:true};
 server=createApp({store,auth,config,providers:{},sync:{}}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const fixture={url:'http://127.0.0.1:'+server.address().port+'/equipa/',admin:admin.email,support:support.email,
  customer:customer.email,uid:customer.uid,password,reference,expiry:expire(31).slice(0,10)};
 const child=spawn('python',['tests/browser-team.py'],{env:{...process.env,TEAM_FIXTURE:JSON.stringify(fixture)},stdio:'inherit'});
 const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});
 if(code!==0)throw new Error('Falhou a verificação da área da equipa.');
}finally{
 server?.close();
 for(const user of users){
  for(const doc of (await db.collection('platformAudit').where('targetUid','==',user.uid).get()).docs)await doc.ref.delete();
  await store.business(user.uid).delete();
  await auth.deleteUser(user.uid);
 }
 await db.doc('paymentReceipts/'+createHash('sha256').update('paypal:'+reference).digest('hex')).delete();
 await Promise.all([deleteApp(app),deleteApp(dataApp)]);
}
