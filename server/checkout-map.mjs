import {decrypt} from './security.mjs';
import {assertWritable} from './access.mjs';
import {checkoutAttributes,formValues,validateMap} from '../web/checkout-map.mjs';

const invalid=(message,status=400)=>Object.assign(new Error(message),{status});
const sampleQuery=`query { orders(first:5,reverse:true,sortKey:CREATED_AT){
 nodes { name note customAttributes { key value } lineItems(first:20) { nodes { customAttributes { key value } } } shippingAddress { name phone address1 city province } phone }
} }`;
function sample(order){
 // Apenas informações necessárias à prévia, sem notas privadas, linhas de produto ou credenciais.
 const clean=value=>String(value || '').trim().slice(0,160);
 const shipping_address=Object.fromEntries(['name','phone','address1','city','province'].map(key=>[key,clean(order.shippingAddress?.[key])]));
 const note_attributes=[...formValues(checkoutAttributes(order))].slice(0,80).map(([key,value])=>({key,value:clean(value)}));
 return {name:clean(order.name),phone:clean(order.phone),shipping_address,note_attributes};
}
export function installCheckoutMap(app,{store,providers,config}){
 function connection(req){
  if(req.business.ownerId!==req.user.uid)throw invalid('Apenas o dono da loja pode configurar o formulário.',403);
  assertWritable(req.business,config);
  return store.connection(req.user.uid,'shopify');
 }
 // A loja é sempre obtida pela sessão, nunca por um domínio enviado na consulta.
 app.get('/api/shopify/form',async(req,res)=>{
  const ref=connection(req),shopify=(await ref.get()).data();
  if(!shopify?.shop)throw invalid('Liga primeiro a tua loja em Integrações → Shopify.');
  const {token}=decrypt(shopify.credentials,config.encryptionKey);
  const result=await providers.shopifyGraphql(shopify.shop,token,sampleQuery);
  if(!Array.isArray(result?.orders?.nodes))throw invalid('Não foi possível consultar o formulário. Confirma as permissões de leitura da Shopify.',502);
  const latest=(await ref.get()).data();
  if(latest?.shop!==shopify.shop || latest.connectedAt!==shopify.connectedAt)throw invalid('A ligação mudou. Volta a consultar os campos.',409);
  res.json({shop:latest.shop,revision:latest.checkoutRevision || 0,mapping:latest.checkoutMap || {},samples:result.orders.nodes.slice(0,5).map(sample)});
 });
 app.post('/api/shopify/form',async(req,res)=>{
  const ref=connection(req),{mapping,revision,shop}=req.body || {};
  if(!Number.isSafeInteger(revision) || revision<0 || !shop || Object.keys(req.body).some(key=>!['mapping','shop','revision'].includes(key)))throw invalid('Revê a loja e o formulário antes de guardar.');
  try{validateMap(mapping);}catch(error){throw invalid(error.message);}
  await store.db.runTransaction(async tx=>{
   const owner=(await tx.get(store.business(req.user.uid))).data(),latest=(await tx.get(ref)).data();
   assertWritable(owner,config);
   if(owner.ownerId!==req.user.uid || owner.accountStatus)throw invalid('Acesso recusado.',403);
   if(latest?.shop!==shop || (latest.checkoutRevision || 0)!==revision)throw invalid('A loja ou o formulário mudou. Volta a consultar os campos.',409);
   tx.update(ref,{checkoutMap:mapping,checkoutRevision:revision+1});
  });
  res.json({ok:true,revision:revision+1});
 });
}
