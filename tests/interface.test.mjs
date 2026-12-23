import test from 'node:test';
import assert from 'node:assert/strict';
import {orderGroups,monthName} from '../web/interface.mjs';

test('O gráfico do resumo conta cada pedido uma vez e sinaliza estados inconsistentes',()=>{
 const paid={shopifyFinancialStatus:'paid',shopifyFulfillmentStatus:'fulfilled'};
 assert.deepEqual(orderGroups([]),[0,0,0,0]);
 assert.deepEqual(orderGroups([
  {id:'a',status:'concluido'},
  {id:'b1',status:'concluido',shopifyOrderId:'b',...paid},
  {id:'b2',status:'concluido',shopifyOrderId:'b',...paid},
  {id:'c',status:'pendente'},{id:'d',status:'remarcado'},
  {id:'e',status:'cancelado'},
  {id:'f',status:'concluido',shopifyOrderId:'f'},
  {id:'g1',status:'pendente',shopifyOrderId:'g'},
  {id:'g2',status:'cancelado',shopifyOrderId:'g'},
 ]),[2,2,1,2]);
});

test('O mês da entrega é apresentado em português sem depender da língua do navegador',()=>{
 assert.equal(monthName('2026-12-01'),'Dezembro');
 assert.equal(monthName('2027-03'),'Março');
 assert.equal(monthName(''),'');
});
