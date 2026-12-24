import test from 'node:test';
import assert from 'node:assert/strict';
import {commercialConfig,accountAccess,assertWritable,subscriptionChange} from '../server/access.mjs';
import {isPlatformAdmin,ownerFingerprint} from '../server/roles.mjs';
import {promotionPrice,validatePromotion} from '../server/operations.mjs';

test('A impressão digital do dono está limitada ao projecto autorizado e não vale como credencial',()=>{
 const uid='exampleOwner1',projectId='example-production';
 const digest=ownerFingerprint(projectId,uid);
 const config={...commercialConfig({PLATFORM_OWNER_UID_SHA256:digest,PLATFORM_ADMIN_UIDS:'second'}),projectId};
 assert(isPlatformAdmin(config,uid));
 assert(isPlatformAdmin(config,'second'));
 assert(!isPlatformAdmin(config,digest));
 assert(!isPlatformAdmin(config,'exampleowner1'));
 assert(!isPlatformAdmin({...config,projectId:'different'},uid));
 assert(!isPlatformAdmin({...config,emulators:true},uid));
 assert(!isPlatformAdmin({...config,ownerFingerprint:null},uid));
 assert(!isPlatformAdmin({},uid));
});
test('Suspensão explícita protege as escritas em piloto sem impedir exportação',()=>{
 const business={accessPaused:true};
 assert.equal(accountAccess(business,{}).status,'suspended');
 assert(accountAccess(business,{}).canExport);
 assert.throws(()=>assertWritable(business,{}),{status:402});
 assertWritable({...business,accessPaused:false},{});
});
test('Cupão não aceita valores arbitrários, datas inválidas nem utilizações gratuitas',()=>{
 const now=Date.parse('2026-10-01T10:00Z');
 const valid={code:'TEST-10',limit:2,percent:10,expiresOn:'2026-10-01'};
 assert.equal(validatePromotion(valid,now).expiresAt,'2026-10-01T21:59:59.999Z');
 for(const change of [{code:'../private'},{percent:0},{percent:91},{percent:1.2},{limit:0},{limit:1.2},{used:2},{expiresOn:'2026-09-30'}]){
  assert.throws(()=>validatePromotion({...valid,...change},now),{status:400});
 }
 assert.equal(promotionPrice(10.05,10),9.05);
 const grant={planId:'standard',status:'active',expiresOn:'2026-11-01',method:'bank',revision:0,requestId:'test-discount',amount:90,grossAmount:100,coupon:'TEST-10'};
 assert.equal(subscriptionChange(grant,now).coupon,'TEST-10');
 for(const change of [{method:'manual'},{coupon:'..'},{amount:0},{grossAmount:-1},{status:'trial'}]){
  assert.throws(()=>subscriptionChange({...grant,...change},now),{status:400});
 }
});
