import assert from 'node:assert/strict';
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
const offerCode='MZ-'+randomBytes(4).toString('hex').toUpperCase();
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
 // Verificação directa do servidor, mesmo quando os botões não existem no navegador.
 const api=async(user,path,body)=>{
  const signIn=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password,returnSecureToken:true})});
  const {idToken}=await signIn.json();
  assert(idToken);
  return fetch('http://127.0.0.1:'+server.address().port+'/api'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+idToken,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 };
 const pauseRoute='/admin/businesses/'+customer.uid+'/pause';
 for(const user of [support,customer]){
  for(const path of ['/admin/receipts','/admin/promotions'])assert.equal((await api(user,path)).status,403);
  for(const path of [pauseRoute,'/admin/appearance','/admin/promotions','/admin/promotions/TEST/state'])
   assert.equal((await api(user,path,{})).status,403);
 }
 assert.equal((await api(admin,'/admin/businesses/'+admin.uid+'/pause',{})).status,403);
 assert.equal((await api(admin,'/admin/appearance',{revision:0,palette:'jade',mark:'bag',text:{vContacto:'<script>Nome</script>'}})).status,400);
 assert.equal((await api(admin,'/admin/appearance',{revision:0,palette:'jade',mark:'bag',text:{price:'10'}})).status,400);
 const fixture={offerCode,url:'http://127.0.0.1:'+server.address().port+'/equipa/',admin:admin.email,support:support.email,
  customer:customer.email,uid:customer.uid,password,reference,expiry:expire(31).slice(0,10)};
 const child=spawn('python',['tests/browser-team.py'],{env:{...process.env,TEAM_FIXTURE:JSON.stringify(fixture)},stdio:'inherit'});
 const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});
 if(code!==0)throw new Error('Falhou a verificação da área da equipa.');
 const design=(await api(customer,'/account/appearance'));
 assert.equal(design.status,200);
 const published=await design.json();
 assert.equal(published.revision,1);
 assert.equal(published.text.vContacto,'Nome e telefone');
 assert.equal(published.accent,'#155b93');
 const offer=(await db.doc('platformPromotions/'+offerCode).get()).data();
 assert.equal(offer.used,1);
 const revision=(await store.business(customer.uid).get()).data().subscription.revision;
 const duplicate={planId:'standard',status:'active',expiresOn:fixture.expiry,method:'bank',amount:990,grossAmount:1100,coupon:offerCode,revision,requestId:'new-receipt-'+offerCode};
 const route='/admin/businesses/'+customer.uid+'/subscription';
 assert.equal((await api(admin,route,duplicate)).status,409);
 assert.equal((await api(admin,'/admin/businesses/'+users[3].uid+'/subscription',{...duplicate,amount:991,revision:1})).status,400);
 assert.equal((await db.doc('platformPromotions/'+offerCode).get()).data().used,1);
 assert.equal((await api(admin,pauseRoute,{revision:revision-1,reason:'Pedido antigo',paused:true})).status,409);
 assert.equal((await api(admin,'/admin/appearance',{revision:0,palette:'ocean',mark:'bag'})).status,409);
}finally{
 server?.close();
 // This project is reserved for the browser-team fixture.
 await db.doc('platformSettings/design').delete();
 await db.doc('platformPromotions/'+offerCode).delete();
 if(users[2])await db.doc('promotionUses/'+createHash('sha256').update(JSON.stringify([offerCode,users[2].uid])).digest('hex')).delete();
 for(const user of users){
  for(const doc of (await db.collection('platformAudit').where('actorId','==',user.uid).get()).docs)await doc.ref.delete();
  await store.business(user.uid).delete();
  await auth.deleteUser(user.uid);
 }
 await db.doc('paymentReceipts/'+createHash('sha256').update('paypal:'+reference).digest('hex')).delete();
 await Promise.all([deleteApp(app),deleteApp(dataApp)]);
}
