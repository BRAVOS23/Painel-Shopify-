import {assertWritable} from './access.mjs';
import {readAll} from './paging.mjs';
import {captureSaleCost} from '../web/sales.mjs';
import {decrypt} from './security.mjs';
import {csvOrderStatus} from '../web/sales.mjs';
import {checkoutTime} from '../web/checkout-map.mjs';
export const SHOPIFY_STATUS_AUDIT_VERSION=4;
export function reconciledStatus(row,remote,mapping){
 const incoming=csvOrderStatus(remote.financial_status,remote.fulfillment_status,remote.cancelled_at);
 const deliveryTime=checkoutTime(remote,mapping);
 const fillTime=!row.horario && !row.horarioPreferencia && !row.reagendamentos?.length && (deliveryTime.horario || deliveryTime.horarioPreferencia);
 const confirmed=incoming!=='cancelado' && row.panelConfirmed===true;
 return {...row,...(fillTime?deliveryTime:{}),...(remote.name?{shopifyOrderName:remote.name}:{}),status:incoming==='pendente'?(confirmed?'concluido':row.status==='remarcado'?'remarcado':'pendente'):incoming,panelConfirmed:confirmed,shopifyFinancialStatus:remote.financial_status,shopifyFulfillmentStatus:remote.fulfillment_status};
}
export function createStatusAudit(store,providers,config){
 async function run(uid,{restart=false}={}){
  const release=await store.claim(uid,'shopify');if(!release)return {busy:true};
  const ref=store.connection(uid,'shopify');
  try{
   assertWritable((await store.business(uid).get()).data(),config);
   const connection=(await ref.get()).data();if(!connection)throw Object.assign(new Error('Ligue a Shopify antes de verificar os pedidos.'),{status:400});
   let audit=connection.statusAudit;
   if(audit?.version!==SHOPIFY_STATUS_AUDIT_VERSION || restart){
    const saved=await readAll(store.records(uid,'vendas'),{select:['record.shopifyOrderId','record.shopifyOrderName','record.horario','record.horarioPreferencia','record.data','record.status','record.reagendamentos']});
    const {token}=decrypt(connection.credentials,config.encryptionKey),hasAllOrders=providers.shopifyScopes?(await providers.shopifyScopes(connection.shop,token)).includes('read_all_orders'):null;
    const rows=saved.docs.map(doc=>doc.data().record).filter(row=>/^\d+$/.test(row?.shopifyOrderId || ''));
    const pendingDetails=rows.filter(row=>['pendente','remarcado'].includes(row.status) && (!row.shopifyOrderName || (!row.horario && !row.horarioPreferencia && !row.reagendamentos?.length)));
    pendingDetails.sort((a,b)=>(b.data || '').localeCompare(a.data || ''));
    const ids=[...new Set([...pendingDetails,...rows].map(row=>row.shopifyOrderId))];
    audit={version:SHOPIFY_STATUS_AUDIT_VERSION,ids,hasAllOrders,cursor:0,rowOffset:0,checked:0,unavailable:0,startedAt:new Date().toISOString(),completedAt:null};
    if(ids.length>500){await ref.update({statusAudit:audit,lastError:null});return {partial:true,checked:0,total:ids.length,unavailable:0,message:'Lista preparada. Os estados serão verificados nos próximos lotes.'};}
   }
   if(audit.completedAt && !restart)return {partial:false,checked:audit.checked,total:audit.ids.length,unavailable:audit.unavailable,requiresAllOrders:audit.unavailable>0 && audit.hasAllOrders===false};
   const ids=audit.ids.slice(audit.cursor,audit.cursor+5),{token}=decrypt(connection.credentials,config.encryptionKey);
   if(ids.length){
    const states=await providers.shopifyOrderStatuses(connection.shop,token,ids),byId=new Map(states.map(order=>[String(order.id),order]));
    const owned=await store.records(uid,'vendas').where('record.shopifyOrderId','in',ids).get();
    const stamp=JSON.stringify(states.map(order=>[order.id,order.updated_at,order.financial_status,order.fulfillment_status,order.cancelled_at,order.name,checkoutTime(order,connection.checkoutMap)]).sort());
    const offset=audit.rowStamp===stamp?(audit.rowOffset || 0):0;
    const products=(await readAll(store.records(uid,'produtos'),{select:['record.id','record.nome','record.aliases','record.custo','record.costConfigured'],budget:{pages:0,maxPages:5}})).docs.map(doc=>doc.data().record);
    const items=owned.docs.filter(doc=>byId.has(doc.data().record.shopifyOrderId)).sort((a,b)=>a.id.localeCompare(b.id)).map(doc=>{const row=doc.data().record,remote=byId.get(row.shopifyOrderId);return {record:captureSaleCost(reconciledStatus(row,remote,connection.checkoutMap),products),sourceUpdatedAt:remote.updated_at,statusOnly:true};});
    const chunk=items.slice(offset,offset+10);await store.importedMany(uid,'vendas',chunk);
    if(offset+chunk.length<items.length){audit={...audit,rowOffset:offset+chunk.length,rowStamp:stamp};}
    else audit={...audit,cursor:audit.cursor+ids.length,checked:audit.checked+states.length,unavailable:audit.unavailable+ids.filter(id=>!byId.has(id)).length,rowOffset:0,rowStamp:null};
   }
   const partial=audit.cursor<audit.ids.length;if(!partial)audit.completedAt=new Date().toISOString();
   await ref.update({statusAudit:audit,lastError:null});
   return {partial,checked:audit.checked,total:audit.ids.length,unavailable:audit.unavailable,requiresAllOrders:audit.unavailable>0 && audit.hasAllOrders===false,message:partial?'A verificar os estados dos pedidos guardados na Shopify…':audit.unavailable?(audit.hasAllOrders===false?'Alguns pedidos antigos não puderam ser consultados. Reautoriza a Shopify em Integrações para pedir o acesso read_all_orders a pedidos com mais de 60 dias.':'Alguns pedidos não estão disponíveis na Shopify. Os seus dados no painel foram preservados.'):null};
  }catch(error){if((await ref.get()).exists)await ref.update({lastError:error.message});throw error;}
  finally{await release();}
 }
 return {run};
}
