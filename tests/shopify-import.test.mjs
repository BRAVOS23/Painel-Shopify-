import test from 'node:test';
import assert from 'node:assert/strict';
import {readShopifyCSV,planImport} from '../web/shopify-import.mjs';
import {discover,validateMap,suggestMap} from '../web/checkout-map.mjs';
import {shopifyRecords} from '../server/model.mjs';
import {countOrders,effectiveSales} from '../web/sales.mjs';

const header='Name,Id,Financial Status,Fulfillment Status,Created at,Currency,Lineitem name,Lineitem quantity,Lineitem price,Lineitem discount,Subtotal,Shipping Name,Shipping Phone,Note Attributes,Notes';
const row='#541,211,paid,fulfilled,2026-01-19,MZN,Produto de teste,1,840,0,840,Defeito,840000001,"Nome completo: Cliente\nWhatsApp: +258840000001\nDestino da encomenda: Matola\nPeríodo: 09h30","Ligar, depois de ""chegar"""';
const raw=(...rows)=>readShopifyCSV('\uFEFF'+[header,...rows].join('\r\n'));
const map={nome:'nome completo',contacto:'whatsapp',alternativo:'',local:'destino da encomenda',provincia:'',horario:'período'};

test('Descoberta usa campos de vários pedidos e as mesmas escolhas no CSV e na API Shopify',()=>{
 const file=raw(row,row.replace('211','212').replace('Nome completo','Outro nome'));
 const keys=discover(file.groups.map(group=>group.order));
 assert(keys.includes('outro nome'));assert.equal(suggestMap(keys).contacto,'whatsapp');
 const imported=planImport(file,map,[],[]);
 const [csv]=imported.records;
 const [api]=shopifyRecords({...file.groups[0].order,created_at:'2026-01-19',currency:'MZN',line_items:[{id:9,quantity:1,price:840,title:'Produto de teste'}]},[],'MZN',map);
 assert.equal(csv.local,'Matola');assert.equal(csv.horario,'09:30');assert.equal(csv.contacto,'Cliente +258840000001');
 for(const key of ['contacto','horario','local'])assert.equal(api[key],csv[key]);
 assert.equal(csv.descricao,'Ligar, depois de "chegar"');
 assert.equal(csv.status,'concluido');
 assert.equal(effectiveSales([api,csv]).length,1);
});

test('Nomes reservados, campos privados e correspondências ambíguas não são utilizados',()=>{
 const keys=discover([{note_attributes:['_private','token','constructor','__proto__','Senha','<svg>','Telefone'].map(key=>({key,value:'sigiloso'}))}]);
 assert.deepEqual(keys,['telefone']);
 for(const bad of [{...map,contacto:'nome completo'},{...map,local:'__proto__'},{...map,uid:'outra-conta'}])assert.throws(()=>validateMap(bad));
});

test('Mesmo Id não duplica pedidos, mesmo que o CSV seja reenviado ou contenha cópias',()=>{
 const first=planImport(raw(row,row),map,[],[]);
 assert.equal(first.duplicates,1);assert.equal(first.created,1);assert.equal(first.records.length,1);
 const repeated=planImport(raw(row),map,first.records,[]);
 assert.equal(repeated.created,0);assert.equal(repeated.updated,0);
 assert.deepEqual(repeated.records,first.records);
 assert.throws(()=>raw(row,row.replace('paid','refunded')),/mesmo Id/);
 const edited={...first.records[0],descricao:'Nota editada',noteEdited:true,local:'Loja',horario:'11:30'};
 const refreshed=planImport(raw(row.replace('paid','refunded')),map,[edited],[]);
 assert.equal(refreshed.records[0].descricao,'Nota editada');
 assert.equal(refreshed.records[0].status,'cancelado');
 assert.equal(refreshed.records[0].horario,'11:30');
 assert.equal(refreshed.records[0].local,'Loja');
});

test('Linhas adicionais preservam os produtos e contam o subtotal uma única vez',()=>{
 const extra='#541,,,,,,Produto 2,2,100,20,,,,,';
 const items=planImport(raw(row.replace('0,840,Defeito','0,1020,Defeito'),extra),map,[],[]);
 assert.equal(items.created,1);assert.equal(countOrders(items.records),1);
 assert.deepEqual(items.records.map(item=>item.valor),[840,180]);
 assert.equal(items.records[1].quantidade,2);
 assert.throws(()=>planImport(raw(row,extra),map,[],[]),/subtotal/);
});

test('CSV inválido não muda o estado anterior nem usa datas ou valores inventados',()=>{
 const source=[{id:'original',status:'pendente'}];
 const invalid=[row.replace('MZN','USD'),row.replace('01-19','02-31'),row.replace('211',''),row.replace('1,840','0,840'),row.replace('0,840,Defeito','0,abc,Defeito'),row.slice(0,-1)];
 for(const bad of invalid)assert.throws(()=>planImport(raw(row.replace('211','213'),bad),map,source,[]));
 assert.deepEqual(source,[{id:'original',status:'pendente'}]);
});
