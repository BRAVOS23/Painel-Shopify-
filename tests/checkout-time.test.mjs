import test from 'node:test';
import assert from 'node:assert/strict';
import {readShopifyCSV,planImport} from '../web/shopify-import.mjs';
import {deliveryTimeFields,normalizeDeliveryTime,appendAlternateContact,deliveryGroup,scheduleOrder} from '../web/orders.mjs';
import {checkoutDetails,discover,suggestMap} from '../web/checkout-map.mjs';
import {createProviders} from '../server/providers.mjs';
import {shopifyRecords} from '../server/model.mjs';
import {reconciledStatus} from '../server/status-audit.mjs';
test('API Shopify lê hora do checkout em atributos REST e GraphQL',()=>{
 const order={id:1,currency:'MZN',created_at:'2026-11-09',line_items:[{id:2,title:'Produto',quantity:1,price:'100'}]};
 for(const attribute of [{name:'Hora da entrega',value:'15:00'},{key:'Horário da entrega',value:'23'}])assert.equal(shopifyRecords({...order,note_attributes:[attribute]})[0].horario,normalizeDeliveryTime(attribute.value));
 assert.equal(shopifyRecords({...order,note_attributes:[{name:'Hora da entrega',value:'88'}]})[0].horario,'');
});
test('verificação preenche número e hora Shopify sem substituir horários locais',()=>{
 const remote={name:'#1007',financial_status:'pending',fulfillment_status:'unfulfilled',note_attributes:[{key:'Hora',value:'de tarde'},{key:'Horário de entrega',value:'9h30'}]};
 const row={id:'saved',shopifyOrderId:'123',status:'pendente',horario:''};
 const recovered=reconciledStatus(row,remote);
 assert.equal(recovered.shopifyOrderName,'#1007');
 assert.equal(recovered.shopifyOrderId,'123');
 assert.equal(recovered.horario,'09:30');
 assert.equal(reconciledStatus({...row,horario:'14:30'},remote).horario,'14:30');
 assert.equal(reconciledStatus({...row,reagendamentos:[{}]},remote).horario,'');
 assert.equal(normalizeDeliveryTime('3:15 PM'),'15:15');
 assert.equal(normalizeDeliveryTime('08:30:00'),'08:30');
 assert.equal(normalizeDeliveryTime('08:70'),'');
});
test('preferência de entrega em texto é preservada no pedido e na verificação Shopify',()=>{
 const note_attributes=[{key:'Horário de entrega',value:'antes das 10'}];
 const source={id:1,currency:'MZN',created_at:'2026-11-09',line_items:[{id:2,title:'Produto',quantity:1,price:'100'}],note_attributes};
 const [row]=shopifyRecords(source);
 assert.equal(row.horario,'');
 assert.equal(row.horarioPreferencia,'antes das 10');
 for(const text of ['28/11/2026','Depois da oração,\nse estiver em casa','  combinar com a minha irmã  ']){
  assert.deepEqual(deliveryTimeFields(text),{horario:'',horarioPreferencia:text});
  assert.equal(shopifyRecords({...source,note_attributes:[{key:'Data e hora da entrega',value:text}]})[0].horarioPreferencia,text);
 }
 assert.equal(deliveryGroup('provincias','2026-11-16'),'semana3');
 assert.equal(deliveryGroup('aguarda_sinal','2026-11-16'),'aguarda_sinal');
 assert.equal(reconciledStatus({...row,horarioPreferencia:''},{note_attributes}).horarioPreferencia,'antes das 10');
 assert.equal(reconciledStatus(row,{note_attributes:[{key:'Hora',value:'13h'}]}).horarioPreferencia,'antes das 10');
 const moved=scheduleOrder(row,{date:'2026-11-12',group:'aguarda_sinal'});
 assert.equal(moved.semana,'aguarda_sinal');
 assert.equal(moved.horarioPreferencia,'antes das 10');
});
test('reimportar CSV preenche todas as linhas sem hora e preserva horários e reagendamentos',()=>{
 const csv=readShopifyCSV('Id,Financial Status,Fulfillment Status,Cancelled at,Created at,Note Attributes\n123,pending,unfulfilled,,2026-11-08,"Hora da entrega: 15:00\nContacto alternativo: 840000002"');
 const vendas=[{id:'a',horario:''},{id:'b',horario:''},{id:'c',horario:'12:00'},{id:'d',horario:'',reagendamentos:[{de:'2026-10-10',para:'2026-11-10',semanaAnterior:'semana2',semanaNova:'semana2',horario:'',alteradoEm:'2026-10-10T10:00:00Z'}]}].map(row=>({...row,shopifyOrderId:'123',status:'pendente'}));
 const plan=planImport(csv,{nome:'',local:'',provincia:'',contacto:'',horario:'hora da entrega',alternativo:'contacto alternativo'},vendas,[]);
 assert.equal(plan.updated,4);
 assert.deepEqual(plan.records.map(row=>row.horario),['15:00','15:00','12:00','']);
 assert.equal(plan.records.length,4);assert.equal(plan.records[0].contacto,'840000002');
 assert.deepEqual(vendas.map(row=>row.horario),['','','12:00','']);
});

test('contacto alternativo é opcional e não duplica números com prefixo internacional',()=>{
 assert.equal(appendAlternateContact('Cliente +258840000001','84 000 0001'),'Cliente +258840000001');
 assert.equal(appendAlternateContact('Cliente 840000001','850000002'),'Cliente 840000001 / 850000002');
 assert.equal(appendAlternateContact('Cliente 840000001 / 850000002','+258850000002'),'Cliente 840000001 / 850000002');
 assert.equal(appendAlternateContact('Cliente 840000001','-'),'Cliente 840000001');
});
test('API Shopify inclui contacto alternativo do checkout',()=>{
 const order={id:1,currency:'MZN',created_at:'2026-11-09',shipping_address:{name:'Cliente',phone:'840000001'},note_attributes:[{key:'Contacto alternativo',value:'850000002'}],line_items:[{id:2,title:'Produto',quantity:1,price:'100'}]};
 assert.equal(shopifyRecords(order)[0].contacto,'Cliente 840000001 / 850000002');
 assert.equal(shopifyRecords({...order,note_attributes:[{name:'Contacto alternativo',value:'+258840000001'}]})[0].contacto,'Cliente 840000001');
});

test('a sugestão e o processamento aceitam variantes de nomes e horas, sem adivinhar intervalos',()=>{
 const samples=[
  ['⏰ Hora de entrega *','às 9h30min','09:30'],
  ['Horário para a entrega (opcional)','13 horas e 05 minutos','13:05'],
  ['delivery_time','3:05 p.m.','15:05'],
  ['Horário de entrega:','16:30 h','16:30'],
  ['Hora preferida?','00h00','00:00']
 ];
 for(const [key,value,expected] of samples){
  const order={note_attributes:[{key,value}]};
  const mapping=suggestMap(discover([order]));
  assert.equal(mapping.horario,key.toLowerCase());
  assert.equal(checkoutDetails(order,mapping).horario,expected);
  assert.equal(checkoutDetails(order).horario,expected);
 }
 for(const value of ['entre as 10h e as 12h','antes das 8','24:00','15 minutos','13h75']){
  assert.deepEqual(deliveryTimeFields(value),{horario:'',horarioPreferencia:value});
 }
});

test('a verificação de um pedido antigo usa o campo da loja e respeita os horários definidos no painel',()=>{
 const row={id:'old',status:'pendente',horario:''};
 const mapping={horario:'turno combinado'};
 const remote={financial_status:'pending',fulfillment_status:'unfulfilled',note_attributes:[
  {key:'Hora',value:'13:00'},{key:'Turno combinado *',value:'às 16h30'}
 ]};
 assert.equal(reconciledStatus(row,remote,mapping).horario,'16:30');
 const symbol={...remote,note_attributes:[...remote.note_attributes,{key:'⏰',value:'17h10'}]};
 assert.equal(reconciledStatus(row,symbol,{horario:'⏰'}).horario,'17:10');
 assert.equal(checkoutDetails(symbol,{horario:'⏰'}).horario,'17:10');
 assert.equal(reconciledStatus({...row,horario:'14:30'},remote,mapping).horario,'14:30');
 assert.equal(reconciledStatus({...row,reagendamentos:[{}]},remote,mapping).horario,'');
 assert.equal(reconciledStatus({...row,horarioPreferencia:'Depois das 18h'},remote,mapping).horario,'');
});
test('propriedades dos artigos, notas formatadas e CSV preservam hora e notas sem inferir a hora de criação',()=>{
 const source={id:1,currency:'MZN',created_at:'2026-11-09T10:00:00',line_items:[
  {id:2,title:'Produto A',quantity:1,price:100},
  {id:3,title:'Produto B',quantity:1,price:90,properties:[{name:'Hora de entrega',value:'9h25'}]}
 ]};
 assert.deepEqual(shopifyRecords(source).map(row=>row.horario),['09:25','09:25']);
 const conflict={line_items:[...source.line_items,{properties:[{name:'Hora de entrega',value:'11h'}]}]};
 assert.equal(checkoutDetails(conflict).horario,'');
 const note='Ligar às 7h\nHora de entrega: 10h35';
 const [row]=shopifyRecords({...source,note,line_items:source.line_items.slice(0,1)});
 assert.equal(row.horario,'10:35');assert.equal(row.descricao,note);
 for(const note of ['Ligar às 8h','Hora do pedido: 8h','Hora de entrega: ligar para 840000001','_hora: 09h']){
  assert.equal(checkoutDetails({created_at:source.created_at,note}).horario,'');
 }
 const csv=readShopifyCSV('Id,Financial Status,Created at,Notes,Lineitem properties,Delivery Time,Note Attributes\n1,pending,2026-05-05,"'+note+'",,,\n2,pending,2026-05-05,,Hora: 8h30,,\n3,pending,2026-05-05,,,12:05,\n4,pending,2026-05-05,,,,Hora da entrega:: 18h05');
 assert.deepEqual(csv.groups.map(({order})=>checkoutDetails(order).horario),['10:35','08:30','12:05','18:05']);
});

test('GraphQL carrega campos de artigos na sincronização, na leitura por webhook e na auditoria',async()=>{
 const order={legacyResourceId:'100',name:'#100',createdAt:'2026-10-12T08:00:00Z',updatedAt:'2026-10-12T09:00:00Z',displayFulfillmentStatus:'UNFULFILLED',displayFinancialStatus:'PENDING',currencyCode:'MZN',
  lineItems:{nodes:[{id:'gid://shopify/LineItem/1',title:'Produto',quantity:1,originalUnitPriceSet:{shopMoney:{amount:'100'}},discountAllocations:[],customAttributes:[{key:'Janela da loja',value:'9h10'}]}],pageInfo:{hasNextPage:false}}};
 const providers=createProviders({shopifyVersion:'2026-07'},async(_url,options)=>{
  const {query}=JSON.parse(options.body);
  assert.match(query,/lineItems[^}]*customAttributes/);
  assert.equal(query.split('{').length,query.split('}').length);
  return Response.json({data:{orders:{nodes:[order],pageInfo:{hasNextPage:false}},order,nodes:[order]}});
 });
 const shop='test.myshopify.com',mapping={horario:'janela da loja'};
 const page=await providers.shopifyOrdersPage(shop,'fixture','2026-10-01','2026-10-12');
 const single=await providers.shopifyOrder(shop,'fixture','100');
 for(const data of [page.orders[0],single])assert.equal(shopifyRecords(data,[],'MZN',mapping)[0].horario,'09:10');
 const [remote]=await providers.shopifyOrderStatuses(shop,'fixture',['100']);
 assert.equal(reconciledStatus({status:'pendente'},remote,mapping).horario,'09:10');
});
