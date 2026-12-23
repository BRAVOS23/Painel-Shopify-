import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {encrypt} from '../server/security.mjs';
import {createFreeSync} from '../worker/sync.mjs';

const order={id:1,created_at:'2026-03-12',updated_at:'2026-03-13',currency:'MZN',line_items:[]};
const row={campaign_id:'42',campaign_name:'Caneca',date_start:'2026-03-12',spend:'45'};

function fixture(){
 const encryptionKey=randomBytes(32).toString('base64');
 const connection={shop:'exemplo.myshopify.com',credentials:encrypt({token:'fixture'},encryptionKey),accountId:'act_42',currency:'MZN'};
 const product={id:'p1',nome:'Caneca de chá',aliases:['Caneca']};
 const counters={queries:0,releases:0},saved=[];
 const query={
  select(){return this;},limit(){return this;},
  async get(){counters.queries++;return {docs:[{data:()=>({record:product})}],size:1};}
 };
 const store={
  claim:async()=>()=>{counters.releases++;},
  business:()=>({get:async()=>({data:()=>({currency:'MZN'})})}),
  connection:()=>({get:async()=>({exists:true,data:()=>connection}),update:async patch=>Object.assign(connection,patch)}),
  records(uid,name){assert.equal(uid,'loja');assert.equal(name,'produtos');return query;},
  async importedMany(uid,name,items){saved.push(...items);}
 };
 const providers={
  shopifyOrdersPage:async()=>({orders:[],after:null}),
  shopifyOrder:async()=>order,
  metaInsightsPage:async()=>({rows:[],after:null})
 };
 const sync=createFreeSync(store,providers,{encryptionKey});
 return {run:provider=>sync.run('loja',provider),webhook:sync.processWebhook,connection,counters,providers,saved,query};
}

for(const provider of ['shopify','meta']){
 test(provider+' avança o cursor e termina páginas vazias sem ler o catálogo',async()=>{
  const {run,counters,connection,providers}=fixture();
  let page=0;
  providers[provider==='shopify'?'shopifyOrdersPage':'metaInsightsPage']=async()=>({orders:[],rows:[],after:++page===1?'seguinte':null});
  assert.equal((await run(provider)).partial,true);
  assert.equal(connection.progress.after,'seguinte');
  assert.equal((await run(provider)).partial,false);
  assert.equal(connection.progress,null);
  assert.ok(connection.lastSync);
  assert.deepEqual(counters,{queries:0,releases:2});
 });

 test(provider+' dispensa o catálogo com credenciais ausentes ou falha do fornecedor',async()=>{
  const {run,counters,connection,providers}=fixture();
  providers[provider==='shopify'?'shopifyOrdersPage':'metaInsightsPage']=async()=>{throw new Error('indisponível');};
  await assert.rejects(run(provider),provider==='meta'?{diagnosticCode:'META_SYNC_FETCH'}:/indisponível/);
  assert.ok(connection.lastError);
  delete connection.credentials;
  await assert.rejects(run(provider),provider==='meta'?{diagnosticCode:'META_SYNC_READ_TOKEN'}:TypeError);
  assert.equal(connection.lastSync,undefined);
  assert.deepEqual(counters,{queries:0,releases:2});
 });

 test(provider+' consulta o catálogo uma vez por lote com linhas e associa o produto',async()=>{
  const {run,counters,providers,saved}=fixture();
  providers.shopifyOrdersPage=async()=>({orders:[{...order,line_items:[1,2].map(id=>({id,title:'Caneca',quantity:1,price:'30'}))}],after:null});
  providers.metaInsightsPage=async()=>({rows:[row,{...row,campaign_id:'43'}],after:null});
  assert.equal((await run(provider)).count,2);
  assert.deepEqual(saved.map(item=>item.record.produto),['Caneca de chá','Caneca de chá']);
  assert.deepEqual(counters,{queries:1,releases:1});
 });
}

test('Meta mantém diagnósticos e progresso quando a leitura do catálogo falha',async()=>{
 const {run,connection,providers,query,saved,counters}=fixture();
 connection.progress={after:'anterior',since:'2026-03-01',until:'2026-03-12'};
 providers.metaInsightsPage=async()=>({rows:[row],after:'seguinte'});
 query.get=async()=>{throw new Error('indisponível');};
 await assert.rejects(run('meta'),{diagnosticCode:'META_SYNC_READ_CATALOG'});
 assert.equal(connection.progress.after,'anterior');
 assert.equal(saved.length,0);
 assert.equal(counters.releases,1);
});

test('um webhook Shopify sem linhas termina sem consultar o catálogo',async()=>{
 const {webhook,connection,counters}=fixture();
 const data={ownerId:'loja',shop:connection.shop,orderId:'1'};
 const result=await webhook({data:()=>data,ref:{update:async patch=>Object.assign(data,patch)}});
 assert.deepEqual(result,{count:0,partial:false});
 assert.equal(data.status,'done');
 assert.deepEqual(counters,{queries:0,releases:1});
});
