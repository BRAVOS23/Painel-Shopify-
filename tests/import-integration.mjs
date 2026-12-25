// Emuladores locais e respostas Shopify fictícias. Não consulta lojas reais.
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createStore} from '../server/store.mjs';
import {createApp} from '../server/app.mjs';
import {createSync} from '../server/sync.mjs';
import {encrypt} from '../server/security.mjs';

process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST=process.env.FIRESTORE_EMULATOR_HOST==='127.0.0.1:8185'?'127.0.0.1:8185':'127.0.0.1:8080';
const app=initializeApp({projectId:'demo-painel'},'import-tests');
const db=getFirestore(app),auth=getAuth(app),store=createStore(db),users=[];
const password=randomBytes(16).toString('hex'),shop='teste-formulario.myshopify.com';
const config={emulators:true,projectId:'demo-painel',baseUrl:'http://127.0.0.1',webApiKey:'demo-key',authDomain:'demo-painel.firebaseapp.com',encryptionKey:randomBytes(32).toString('base64')};
const attrs=[{key:'Telefone do cliente',value:'840000001'},{key:'Bairro escolhido',value:'Matola'},{key:'token',value:'nunca-divulgar'}];
const slot={key:'Turno combinado',value:'às 16h35min'};
const shopProducts=[{id:'99',title:'Chá de limão'},{id:'100',title:'Chá de gengibre'}];
const providers={
 shopifyProductsPage:async(_shop,_token,cursor)=>({products:[shopProducts[cursor?1:0]],after:cursor?null:'second'}),
 shopifyProductsByIds:async(_shop,_token,ids)=>shopProducts.filter(p=>ids.includes(p.id)),
 shopifyGraphql:async(domain,token,query)=>{
  assert.equal(domain,shop);assert.equal(token,'nunca-divulgar');assert.match(query,/first:5/);
  assert.match(query,/lineItems.*customAttributes/);
  return {orders:{nodes:[{name:'#1001',note:'nunca-divulgar',customAttributes:attrs,
    lineItems:{nodes:[{customAttributes:[slot,{key:'_detalhes',value:'nunca-divulgar'}]}]}}]}};
 },
 shopifyOrderStatuses:async(_shop,_token,ids)=>ids.map(id=>({
  id,updated_at:'2026-05-05T11:00:00Z',financial_status:'pending',fulfillment_status:'unfulfilled',
  note_attributes:[{key:'Turno combinado',value:'16:35'}]
 })),
 shopifyOrders:async()=>[{id:'128',name:'#1001',currency:'MZN',created_at:'2026-05-03',
  note_attributes:attrs,line_items:[{id:87,title:'Caneca',quantity:1,price:120,properties:[slot]}]}]
};
const sync=createSync(store,providers,config),server=createApp({store,auth,providers,sync,config}).listen(0,'127.0.0.1');
await new Promise(resolve=>server.once('listening',resolve));
const url='http://127.0.0.1:'+server.address().port;
async function signup(){
 const email='import-'+randomBytes(8).toString('hex')+'@example.test';
 const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
 assert(response.ok);
 const user=await response.json();
 users.push(user);
 await store.ensureBusiness(user.localId,email);
 return user;
}
function call(user,body){
 return fetch(url+'/api/shopify/form',{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(user?{Authorization:'Bearer '+user.idToken}:{})},...(body?{body:JSON.stringify(body)}:{})});
}
try{
 const owner=await signup(),other=await signup();
 const ref=store.connection(owner.localId,'shopify');
 await ref.set({shop,credentials:encrypt({token:'nunca-divulgar'},config.encryptionKey)});
 assert.equal((await call(null)).status,401);
 assert.equal((await call(other)).status,400);
 const response=await call(owner);
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'no-store');
 const sample=await response.json();
 assert(!JSON.stringify(sample).includes('nunca-divulgar'));
 const mapping={nome:'',contacto:'telefone do cliente',local:'bairro escolhido',provincia:'',alternativo:'',horario:'turno combinado'};
 const payload={revision:0,shop,mapping};
 assert.equal((await call(other,payload)).status,409);
 assert.equal((await call(owner,{...payload,uid:other.localId})).status,400);
 assert.equal((await call(owner,{...payload,mapping:{...mapping,local:mapping.contacto}})).status,400);
 await store.business(owner.localId).update({accessPaused:true});
 assert.equal((await call(owner,payload)).status,402);
 await store.business(owner.localId).update({accessPaused:false});
 const child=spawn('python3',['tests/browser-import.py'],{env:{...process.env,IMPORT_FIXTURE:JSON.stringify({url,email:owner.email,password})},stdio:'inherit'});
 assert.equal(await new Promise(resolve=>child.once('exit',resolve)),0);
 const saved=(await ref.get()).data();
 assert.deepEqual(saved.checkoutMap,mapping);
 assert.equal((await call(owner,payload)).status,409);
 assert.equal((await store.state(owner.localId)).vendas.length,1);
 await sync.run(owner.localId,'shopify');await sync.run(owner.localId,'shopify');
 const sales=(await store.state(owner.localId)).vendas;
 assert.equal(sales.length,2);
 const synced=sales.find(sale=>sale.shopifyOrderId==='128');
 assert.equal(synced.local,'Matola');assert.equal(synced.contacto,'840000001');
 assert.equal(synced.horario,'16:35');
 assert.equal(sales.find(sale=>sale.shopifyOrderId==='347').horario,'16:35');
 assert.equal((await store.state(other.localId)).vendas.length,0);
 const catalog=(await store.state(owner.localId)).produtos;
 assert.equal(catalog.length,1);
 assert.equal(catalog[0].shopifyProductId,'99');
 assert.equal(catalog[0].costConfigured,false);
 assert.equal((await store.state(other.localId)).produtos.length,0);
 console.log('PASS: acesso por negócio, configuração com revisão, privacidade, sincronização e reimportação sem duplicados.');
}finally{
 server.close();
 for(const user of users){
  const ref=store.business(user.localId);
  for(const child of ['vendas','produtos','connections','leases'])for(const doc of (await ref.collection(child).get()).docs)await doc.ref.delete();
  await ref.delete();await auth.deleteUser(user.localId);
 }
 await deleteApp(app);
}
