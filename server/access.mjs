export const LEGAL_VERSION='2026-10-15';
import {validDay} from '../web/orders.mjs';
export const PLAN_CATALOG=[{id:'pilot',name:'Piloto',price:null},{id:'standard',name:'Essencial',price:null},{id:'business',name:'Profissional',price:null}];
export function commercialConfig(env){return {ownerFingerprint:env.PLATFORM_OWNER_UID_SHA256 || null,supportUids:String(env.PLATFORM_SUPPORT_UIDS || '').split(',').map(id=>id.trim()).filter(Boolean),adminUids:String(env.PLATFORM_ADMIN_UIDS || '').split(',').map(id=>id.trim()).filter(Boolean),requireSubscription:env.SUBSCRIPTION_ENFORCEMENT==='true',operatorName:String(env.OPERATOR_NAME || '').slice(0,160),legalApproved:env.LEGAL_DOCUMENTS_APPROVED==='true' && Boolean(env.OPERATOR_NAME) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.SUPPORT_EMAIL || ''),supportEmail:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.SUPPORT_EMAIL || '')?env.SUPPORT_EMAIL:null};}
export function accountAccess(business,config,now=Date.now()){
 const subscription=business.subscription || {},expiry=Date.parse(subscription.expiresAt || ''),enforced=config.requireSubscription===true;
 const status=business.accessPaused===true?'suspended':!enforced?'pilot':!['active','trial','suspended'].includes(subscription.status)?'pending':subscription.status==='suspended'?'suspended':!Number.isFinite(expiry) || expiry<=now?'expired':subscription.status;
 const legalRequired=config.legalApproved===true && business.legal?.version!==LEGAL_VERSION;
 const canWrite=!business.accountStatus && !legalRequired && status!=='suspended' && (!enforced || ['active','trial'].includes(status));
 return {legalRequired,mode:enforced?'commercial':'pilot',status,canRead:business.accountStatus!=='closed',canWrite,canExport:business.accountStatus!=='closed',planId:subscription.planId || 'pilot',expiresAt:subscription.expiresAt || null,revision:subscription.revision || 0};
}
export function assertWritable(business,config){if(!business)throw Object.assign(new Error('Negócio não encontrado.'),{status:404});if(accountAccess(business,config).legalRequired)throw Object.assign(new Error('Lê e aceita os termos e a privacidade publicados no menu de conta antes de continuar.'),{status:428,diagnosticCode:'LEGAL_ACCEPTANCE_REQUIRED'});if(!accountAccess(business,config).canWrite)throw Object.assign(new Error(business.accountStatus?'A conta está a ser encerrada.':'O acesso está apenas para consulta. A exportação continua disponível; pede a ativação ou renovação do plano.'),{status:402,diagnosticCode:'SUBSCRIPTION_REQUIRED'});}
export function expiryForDay(day){if(!validDay(day))throw Object.assign(new Error('Data de validade inválida.'),{status:400});return new Date(day+'T23:59:59.999+02:00').toISOString();}
export function subscriptionChange(body,now=Date.now()){
 if(!body || Object.keys(body).some(key=>!['planId','status','expiresOn','method','reference','amount','coupon','grossAmount','revision','requestId'].includes(key)))throw Object.assign(new Error('Campos de ativação inválidos.'),{status:400});
 if(!PLAN_CATALOG.some(plan=>plan.id===body.planId) || !['active','trial','suspended'].includes(body.status) || !['manual','mpesa','emola','bank','paypal'].includes(body.method) || !Number.isInteger(body.revision) || body.revision<0 || !/^[A-Za-z0-9_-]{8,100}$/.test(body.requestId || ''))throw Object.assign(new Error('Plano, estado ou revisão inválidos.'),{status:400});
 const expiresAt=body.status==='suspended' && !body.expiresOn?null:expiryForDay(body.expiresOn);
 if(expiresAt && (Date.parse(expiresAt)<=now || Date.parse(expiresAt)>now+3*366*86400000))throw Object.assign(new Error('Escolhe uma validade futura até três anos.'),{status:400});
 if(body.reference!==undefined && (typeof body.reference!=='string' || body.reference.length>120))throw Object.assign(new Error('Referência inválida.'),{status:400});
 if(body.amount!==undefined && (!Number.isFinite(body.amount) || body.amount<0))throw Object.assign(new Error('Valor recebido inválido.'),{status:400});
 if(body.status!=='active' && (body.coupon || body.amount || body.reference))throw Object.assign(new Error('Só um acesso activo pode ter um pagamento.'),{status:400});
 if(body.amount && (body.amount>1000000 || Math.round(body.amount*100)/100!==body.amount))throw Object.assign(new Error('Valor inválido em MT.'),{status:400});
 if(body.method!=='manual' && !(body.amount>0))throw Object.assign(new Error('Indica o valor recebido em MT.'),{status:400});
 let reference=body.reference?.trim() || '';
 if(body.method==='paypal'){
  if(body.status!=='active')throw Object.assign(new Error('Selecciona Activo para registar o pagamento PayPal.'),{status:400});
  reference=reference.trim();
  if(!/^[a-zA-Z0-9]{17}([a-zA-Z0-9]{2})?$/.test(reference))
   throw Object.assign(new Error('Indica o ID de transacção PayPal com 17 ou 19 letras e algarismos.'),{status:400});
  reference=reference.toUpperCase();
  if(!(body.amount>0 && body.amount<=1000000 && Math.round(body.amount*100)/100===body.amount))
   throw Object.assign(new Error('Indica o equivalente entre 0,01 e 1 000 000 MT, com até duas casas decimais.'),{status:400});
 }
 let promotion={};
 if(body.coupon!==undefined || body.grossAmount!==undefined){
  if(body.status!=='active' || body.method==='manual' || !body.amount || typeof body.coupon!=='string' || !/^[A-Z0-9-]{3,25}$/.test(body.coupon) || !Number.isFinite(body.grossAmount) || body.grossAmount<=0 || body.grossAmount>1000000 || Math.round(body.grossAmount*100)/100!==body.grossAmount)throw Object.assign(new Error('Confirma o cupão, o valor original e o pagamento.'),{status:400});
  promotion={coupon:body.coupon,grossAmount:body.grossAmount};
 }
 return {planId:body.planId,status:body.status,expiresAt,method:body.method,reference,...promotion,...(body.amount!==undefined?{amount:body.amount,currency:'MZN'}:{})};
}
