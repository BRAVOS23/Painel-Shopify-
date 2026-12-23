import test from 'node:test';
import assert from 'node:assert/strict';
import {accountAccess,assertWritable,subscriptionChange,expiryForDay,commercialConfig,LEGAL_VERSION} from '../server/access.mjs';
test('PayPal requer transacção, montante em MT e acesso activo',()=>{
 const now=Date.parse('2026-10-15');
 const body={planId:'standard',status:'active',expiresOn:'2026-11-15',method:'paypal',revision:1,requestId:'test-paypal-001',reference:' 2gm82481dh863581d ',amount:450.01};
 const result=subscriptionChange(body,now);
 assert.equal(result.reference,'2GM82481DH863581D');
 assert.equal(result.currency,'MZN');
 assert.equal(result.amount,450.01);
 assert.equal(subscriptionChange({...body,reference:'2gm82481dh863581d21',amount:0.01},now).reference,'2GM82481DH863581D21');
 for(const reference of [undefined,123,'','2GM82481DH863581','2GM82481DH863581D2','2GM82481DH863581D212','2GM82481D 863581D','2GM82481D/863581D'])
  assert.throws(()=>subscriptionChange({...body,reference},now),{status:400});
 for(const amount of [undefined,0,-1,0.001,10.123,1000000.01,Infinity,'120'])
  assert.throws(()=>subscriptionChange({...body,amount},now),{status:400});
 for(const status of ['trial','suspended'])
  assert.throws(()=>subscriptionChange({...body,status},now),{status:400});
});
test('modo piloto não bloqueia contas existentes; modo comercial expira no servidor',()=>{
 const now=Date.parse('2026-10-15T12:00:00Z'),business={subscription:{planId:'standard',status:'active',expiresAt:'2026-10-14T22:00:00Z'}};
 assert(accountAccess(business,{},now).canWrite);const expired=accountAccess(business,{requireSubscription:true},now);assert(!expired.canWrite);assert(expired.canExport);assert.equal(expired.status,'expired');assert.throws(()=>assertWritable(business,{requireSubscription:true}),error=>error.status===402);
 assert.equal(accountAccess({subscription:{...business.subscription,expiresAt:'2090-01-01T00:00:00Z'}},{requireSubscription:true},now).status,'active');assert.equal(accountAccess({subscription:{...business.subscription,status:'suspended'}},{requireSubscription:true},now).status,'suspended');
});
test('termos não aprovados não são impostos; versão publicada é exigida para editar',()=>{
 assert(accountAccess({},{}).canWrite);assert(!accountAccess({},{legalApproved:true}).canWrite);assert(accountAccess({legal:{version:LEGAL_VERSION}},{legalApproved:true}).canWrite);assert.throws(()=>assertWritable({},{legalApproved:true}),error=>error.diagnosticCode==='LEGAL_ACCEPTANCE_REQUIRED');
 const config=commercialConfig({LEGAL_DOCUMENTS_APPROVED:'true'});assert(!config.legalApproved);assert(commercialConfig({LEGAL_DOCUMENTS_APPROVED:'true',OPERATOR_NAME:'Operador',SUPPORT_EMAIL:'support@example.test'}).legalApproved);
});
test('validade respeita fim do dia de Maputo; ativações rejeitam campos e valores inventados',()=>{
 assert.equal(expiryForDay('2026-10-15'),'2026-10-15T21:59:59.999Z');assert.throws(()=>expiryForDay('2026-02-30'));
 const body={planId:'standard',status:'active',expiresOn:'2026-11-15',method:'manual',revision:0,requestId:'test-request-001'};
 assert.equal(subscriptionChange(body,Date.parse('2026-10-15')).planId,'standard');assert.throws(()=>subscriptionChange({...body,admin:true}));assert.throws(()=>subscriptionChange({...body,amount:-1}));assert.throws(()=>subscriptionChange({...body,expiresOn:'2020-01-01'}));assert.throws(()=>subscriptionChange({...body,planId:'not-a-plan'}));
});
