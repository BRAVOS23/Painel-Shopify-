import test from 'node:test';
import assert from 'node:assert/strict';
import {readShopifyCSV,planImport} from '../web/shopify-import.mjs';
import {deliveryTimeFields,normalizeDeliveryTime,appendAlternateContact,deliveryGroup,scheduleOrder} from '../web/orders.mjs';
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
