import test from 'node:test';
import assert from 'node:assert/strict';
import {captureStock} from '../server/stock.mjs';
import {stockCatalog,restoreStock} from '../web/stock.mjs';
import {validateRecord} from '../web/record-schema.mjs';

const product={id:'caneca',nome:'Caneca',aliases:['Caneca grande'],locais:[
 {id:'a',local:'Maputo',quantidade:2},{id:'b',local:'Matola',quantidade:3}
]};
const active=captureStock('produtos',{...product,stockSince:0},null,10);
const pending={id:'venda',produto:'Caneca grande',quantidade:3,status:'pendente'};
const finish=(sale,version)=>captureStock('vendas',{...sale,status:'concluido'},sale,version);
const balance=(sales,item=active)=>stockCatalog([item],sales)[0];
const counts=item=>item.locais.map(location=>location.quantidade);

test('o controlo começa na versão do servidor e nunca consome o histórico já entregue',()=>{
 const old={...pending,status:'concluido'};
 const before=finish(pending,9),current=finish(pending,11);
 assert.equal(active.stockSince,10);
 assert.equal(captureStock('produtos',{...active,stockSince:1},active,100).stockSince,10);
 assert.deepEqual(counts(balance([before,old,pending])),[2,3]);
 assert.deepEqual(counts(balance([captureStock('vendas',{...old,stockVersion:1234},old,12)])),[2,3]);
 assert.deepEqual(counts(balance([current],product)),[2,3]);
 assert.deepEqual(counts(balance([current])),[0,2]);
 assert.deepEqual(counts(active),[2,3]);
});

test('alterar, cancelar, reabrir ou apagar um pedido só afecta a quantidade em vigor',()=>{
 const done=finish(pending,11);
 const edited=captureStock('vendas',{...done,quantidade:4,stockVersion:1},done,21);
 assert.equal(edited.stockVersion,11);
 assert.deepEqual(counts(balance([edited])),[0,1]);
 assert.deepEqual(counts(balance([{...edited,produto:'Outro'}])),[2,3]);
 for(const status of ['pendente','remarcado','cancelado']){
  const reopened=captureStock('vendas',{...edited,status},edited,22);
  assert.equal(reopened.stockVersion,undefined);
  assert.deepEqual(counts(balance([reopened])),[2,3]);
  assert.deepEqual(counts(balance([finish(reopened,23)])),[0,1]);
 }
 assert.deepEqual(counts(balance([])),[2,3]);
});

test('faltas ficam visíveis sem saldos negativos, mesmo sem local definido',()=>{
 const sales=['a','b'].map(id=>finish({...pending,id},11));
 assert.deepEqual(counts(balance(sales)),[0,0]);
 assert.equal(balance(sales).stockShortage,1);
 assert.equal(balance(sales,{...active,locais:[]}).stockShortage,6);
 const replenished={...active,locais:[...active.locais,{id:'c',local:'Beira',quantidade:5}]};
 assert.deepEqual(counts(balance(sales,replenished)),[0,0,4]);
 const duplicate={...active,id:'other',nome:'Outro'};
 assert(stockCatalog([active,duplicate],sales).every(item=>item.stockReview && item.stockSold===0));
});

test('Shopify só conta conclusões confirmadas e prefere as linhas oficiais ao resumo CSV',()=>{
 const csv={...pending,shopifyOrderId:'123'};
 const confirmed=finish({...csv,panelConfirmed:true},15);
 assert.deepEqual(counts(balance([finish(csv,15)])),[2,3]);
 const line={...csv,id:'sh_123_1',shopifyLineItemId:'1',shopifyLineCount:2,status:'concluido',
  shopifyFinancialStatus:'paid',shopifyFulfillmentStatus:'fulfilled',quantidade:1};
 const other={...line,id:'sh_123_2',shopifyLineItemId:'2'};
 const historical=captureStock('vendas',line,null,16);
 assert.deepEqual(counts(balance([historical])),[2,3]);
 assert.deepEqual(counts(balance([confirmed,historical])),[0,2]);
 assert.deepEqual(counts(balance([confirmed,historical,other])),[0,3]);
 const reviewed=captureStock('vendas',line,{...line,shopifyFinancialStatus:'pending'},17);
 assert.deepEqual(counts(balance([reviewed])),[1,3]);
 const imported=captureStock('vendas',line,{...line,status:'pendente'},17);
 assert.deepEqual(counts(balance([imported])),[1,3]);
 const repeated=captureStock('vendas',line,imported,18);
 assert.deepEqual(repeated,imported);
 assert.deepEqual(counts(balance([captureStock('vendas',{...line,status:'cancelado'},repeated,19)])),[2,3]);
});

test('o restauro conserva o saldo líquido sem reutilizar versões de outra conta',()=>{
 const sale=finish(pending,12);
 const [restored]=restoreStock([active],[sale]);
 assert.equal(restored.stockSince,0);
 assert.deepEqual(counts(restored),[0,2]);
 validateRecord('produtos',restored);
 validateRecord('vendas',sale);
 assert.throws(()=>validateRecord('vendas',{...sale,stockVersion:1.5}));
 assert.throws(()=>validateRecord('produtos',{...active,stockSince:-3}));
});
