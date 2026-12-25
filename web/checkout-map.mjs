import {appendAlternateContact,deliveryTimeFields,deliveryTimeKey,deliveryTimeLabels,normalizeDeliveryTime,shopifyDeliveryTime} from './orders.mjs';

// Os nomes são os mesmos no CSV (Note Attributes) e na API (customAttributes).
export const checkoutFields=[
 ['nome','Nome do cliente',['nome','nome completo','cliente','nome do cliente','full name']],
 ['contacto','Contacto principal',['contacto','contato','telefone','whatsapp','telemovel','celular','numero','numero de telefone','phone']],
 ['alternativo','Contacto alternativo',['contacto alternativo','contato alternativo','telefone alternativo','numero alternativo','outro contacto']],
 ['local','Local de entrega',['local de entrega','endereco de entrega','endereco','morada','bairro','local','address']],
 ['provincia','Província',['provincia','province','provincia do cliente','provincia de entrega']],
 ['horario','Horário de entrega',deliveryTimeLabels]
];
const plain=key=>key.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
export function fieldName(value){
 if(typeof value!=='string' || !value.trim() || value.length>120 || /[\x00-\x1f<>]/.test(value))return '';
 const key=value.trim().toLowerCase().replace(/\s+/g,' ');
 if(/^_|^(constructor|prototype)$|token|secret|palavra.passe|senha|password|api.?key|cartao|card.number|cvv|codigo de seguranca|\bpin\b/.test(plain(key)))return '';
 return key;
}
export function formValues(attributes){
 const fields=new Map();
 for(const attribute of attributes || []){
  const name=fieldName(attribute?.name || attribute?.key);
  const value=String(attribute?.value ?? '').trim();
  if(name && value && !fields.has(name))fields.set(name,value);
 }
 return fields;
}
// Alguns formulários de pagamento na entrega usam propriedades dos artigos
// ou uma linha estruturada nas notas. Nunca inferir a hora a partir da data
// de criação, de uma hora no meio de uma frase ou de uma nota não rotulada.
export function checkoutAttributes(order){
 const attributes=[...(order.note_attributes || order.customAttributes || [])];
 const fields=formValues(attributes);
 const properties=new Map();
 for(const item of order.line_items || order.lineItems?.nodes || []){
  for(const [key,value] of formValues(item.properties || item.customAttributes)){
   if(fields.has(key))continue;
   if(!properties.has(key))properties.set(key,new Set());
   properties.get(key).add(value);
  }
 }
 // Evita escolher à sorte entre propriedades diferentes de dois artigos.
 for(const [key,values] of properties){
  if(values.size===1)attributes.push({key,value:[...values][0]});
 }
 // A nota só é uma alternativa quando nenhum campo de horário chegou.
 if(attributes.some(item=>deliveryTimeLabels.includes(deliveryTimeKey(item?.key || item?.name)) && String(item.value ?? '').trim()))return attributes;
 for(const line of String(order.note || '').split(/[\r\n]+/)){
  const split=line.indexOf(':');
  if(split<1 || split>120)continue;
  const key=fieldName(line.slice(0,split));
  if(!deliveryTimeLabels.includes(deliveryTimeKey(key)))continue;
  const value=normalizeDeliveryTime(line.slice(split+1));
  if(value)attributes.push({key,value});
 }
 return attributes;
}
function timeFromFields(attributes,fields,mapping){
 // A escolha literal tem prioridade, inclusive para nomes só com símbolos.
 const chosen=fields.get(mapping?.horario);
 return chosen?deliveryTimeFields(chosen):shopifyDeliveryTime(attributes,mapping?.horario);
}
export function checkoutTime(order,mapping){
 const attributes=checkoutAttributes(order);
 return timeFromFields(attributes,formValues(attributes),mapping);
}
export function discover(samples){
 return [...new Set(samples.flatMap(sample=>[...formValues(checkoutAttributes(sample)).keys()]))].sort();
}
export function suggestMap(keys,saved={}){
 return Object.fromEntries(checkoutFields.map(([key,,aliases])=>{
  if(saved[key]==='' || keys.includes(saved[key]))return [key,saved[key]];
  const normalise=key==='horario'?deliveryTimeKey:plain;
  const candidate=aliases.map(alias=>keys.find(name=>normalise(name)===alias)).find(Boolean);
  return [key,candidate || ''];
 }));
}
export function validateMap(mapping){
 const keys=checkoutFields.map(([key])=>key);
 if(!mapping || typeof mapping!=='object' || Array.isArray(mapping) || Object.keys(mapping).some(key=>!keys.includes(key)))throw new Error('O formulário contém campos desconhecidos.');
 const seen=new Set();
 for(const key of keys){
  const name=mapping[key];
  if(name==='')continue;
  if(!name || fieldName(name)!==name)throw new Error('Revê os nomes dos campos do formulário.');
  if(seen.has(name))throw new Error('O mesmo campo foi escolhido duas vezes. Escolhe um campo diferente ou deixa a segunda opção em branco.');
  seen.add(name);
 }
 return mapping;
}
export function checkoutDetails(order,mapping){
 const address=order.shipping_address || {},attributes=checkoutAttributes(order),fields=formValues(attributes);
 const value=key=>fields.get(mapping?.[key]) || '';
 const standard=keys=>[...fields].find(([key])=>keys.includes(plain(key)))?.[1] || '';
 const nome=value('nome') || address.name || [order.customer?.first_name,order.customer?.last_name].filter(Boolean).join(' ');
 const shipPhone=address.phone || order.phone || '';
 const contacto=value('contacto') || shipPhone;
 const alternativo=value('alternativo') || (!mapping?standard(checkoutFields[2][2]):'');
 const local=value('local') || [address.address1,address.city].filter(Boolean).join(', ');
 const provincia=value('provincia') || address.province || (!mapping?standard(checkoutFields[4][2]):'');
 const time=timeFromFields(attributes,fields,mapping);
 const phones=appendAlternateContact(appendAlternateContact(contacto,shipPhone),alternativo);
 return {nome,contacto,alternativo,local,provincia,...time,displayContact:[nome,phones].filter(Boolean).join(' ')};
}
