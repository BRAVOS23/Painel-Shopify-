// Executar com os emuladores locais. Não comunica com a Shopify.
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createStore} from '../server/store.mjs';
import {createApp} from '../server/app.mjs';
import {stockCatalog} from '../web/stock.mjs';

process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST=process.env.FIRESTORE_EMULATOR_HOST==='127.0.0.1:8185'?'127.0.0.1:8185':'127.0.0.1:8080';
const authApp=initializeApp({projectId:'demo-painel'},'stock-auth');
const dataApp=initializeApp({projectId:'demo-painel-stock'},'stock-data');
const auth=getAuth(authApp),db=getFirestore(dataApp),store=createStore(db);
const password=randomBytes(16).toString('hex');
const {uid,email}=await auth.createUser({email:'stock-'+randomBytes(8).toString('hex')+'@example.test',password});
let server;
try{
 await store.ensureBusiness(uid,email);
 await store.business(uid).update({deliveryPolicy:{enabled:true,amount:0,revision:1}});
 const product={id:'p',nome:'Caneca',custo:10,locais:[{id:'a',local:'Maputo',quantidade:2},{id:'b',local:'Matola',quantidade:3}],stockSince:0};
 const sale={produto:'Caneca',quantidade:1,valor:200,status:'pendente',data:new Date().toISOString().slice(0,10),semana:'semana1',contacto:'Cliente de teste'};
 sale.mes=sale.data.slice(0,7);
 const change=(record,revision)=>({id:record.id,record,revision});
 const patch=(record,revision)=>store.patch(uid,'vendas',[change(record,revision)]);
 const balance=async()=>{
  const state=await store.state(uid);
  return stockCatalog(state.produtos,state.vendas)[0].locais.map(row=>row.quantidade);
 };
 await store.patch(uid,'produtos',[change(product,0)]);
 const orders=['a','b'].map(id=>({...sale,id}));
 await store.patch(uid,'vendas',orders.map(item=>change(item,0)));
 await Promise.all(orders.map(item=>patch({...item,status:'concluido'},1)));
 assert.deepEqual(await balance(),[0,3]);
 await assert.rejects(patch({...orders[0],status:'concluido'},1),{status:409});
 await patch({...orders[0],status:'concluido',quantidade:4},2);
 assert.deepEqual(await balance(),[0,0]);
 await patch({...orders[0],status:'cancelado'},3);
 await patch(orders[1],2);
 assert.deepEqual(await balance(),[2,3]);
 const line={...sale,id:'sh_15_1',shopifyOrderId:'15',shopifyLineItemId:'1',quantidade:3};
 await store.imported(uid,'vendas',line,'2026-01-01');
 const paid={...line,status:'concluido',shopifyFinancialStatus:'paid',shopifyFulfillmentStatus:'fulfilled'};
 for(let n=0;n<2;n++)await store.imported(uid,'vendas',paid,'2026-01-02');
 assert.deepEqual(await balance(),[0,2]);
 await store.imported(uid,'vendas',{...line,status:'cancelado'},'2026-01-03');
 await store.imported(uid,'vendas',paid,'2026-01-02');
 assert.deepEqual(await balance(),[2,3]);
 console.log('PASS: concorrência, conflito, alteração de quantidade, reversão e reenvio Shopify.');
 const config={emulators:true,projectId:'demo-painel',webApiKey:'demo-key',authDomain:'demo-painel.firebaseapp.com',baseUrl:'http://127.0.0.1'};
 server=createApp({store,auth,config,providers:{},sync:{}}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const fixture={url:'http://127.0.0.1:'+server.address().port,email,password};
 const child=spawn('python',['tests/browser-stock.py'],{env:{...process.env,STOCK_FIXTURE:JSON.stringify(fixture)},stdio:'inherit'});
 const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});
 assert.equal(code,0);
}finally{
 server?.close();
 for(const name of ['vendas','produtos'])for(const doc of (await store.records(uid,name).get()).docs)await doc.ref.delete();
 await store.business(uid).delete();
 await auth.deleteUser(uid);
 await Promise.all([deleteApp(authApp),deleteApp(dataApp)]);
}
