import {checkoutDetails,validateMap} from './checkout-map.mjs';
import {appendAlternateContact,deliveryTimeKey,deliveryTimeLabels,validDay} from './orders.mjs';
import {csvOrderStatus,captureSaleCost} from './sales.mjs';
import {normalizeProduct,productResolver} from './catalog.mjs';
import {validateRecord} from './record-schema.mjs';

// A leitura e o plano de importação não alteram os dados do painel.
function readRows(raw){
 const text=raw.replace(/^\uFEFF/,'');
 if(text.includes('\u0000') || text.includes('\ufffd'))throw new Error('Usa o CSV original da Shopify em UTF-8.');
 const first=text.split(/[\r\n]/,1)[0];
 const delimiter=first.split(';').length>first.split(',').length?';':',';
 const rows=[];
 let row=[],cell='',quoted=false,closed=false;
 for(let i=0;i<=text.length;i++){
  const c=text[i];
  if(quoted){
   if(c===undefined)throw new Error('Há aspas por fechar no ficheiro. Exporta os pedidos novamente.');
   if(c==='"' && text[i+1]==='"'){cell+='"';i++;}
   else if(c==='"'){quoted=false;closed=true;}
   else cell+=c;
   continue;
  }
  if(c===delimiter || c==='\n' || c==='\r' || c===undefined){
   row.push(cell.trim());cell='';closed=false;
   if(c===delimiter)continue;
   if(c==='\r' && text[i+1]==='\n')i++;
   if(row.some(Boolean))rows.push(row);
   row=[];
  }else if(c==='"' && !cell && !closed)quoted=true;
  else if(closed || c==='"')throw new Error('Formato CSV inválido. Confirma as aspas e o separador.');
  else cell+=c;
 }
 return rows;
}
function attributes(raw){
 const pairs=[];
 for(const line of String(raw || '').split(/[\r\n]+/)){
  const split=line.indexOf(':');
  if(split>0)pairs.push({key:line.slice(0,split),value:line.slice(split+1).replace(/^:+/,'').trim()});
 }
 return pairs;
}
const fail=(line,reason)=>{throw new Error('Registo '+line+' do CSV. '+reason);};
function cents(value,line){
 if(!/^\d+(?:[.,]\d{1,2})?$/.test(value || ''))fail(line,'Confirma o valor em meticais, sem separador de milhares.');
 const amount=Math.round(Number(value.replace(',','.'))*100);
 if(!Number.isSafeInteger(amount))fail(line,'O valor é demasiado alto.');
 return amount;
}
export function readShopifyCSV(text){
 const [header,...rows]=readRows(text);
 if(!rows.length)throw new Error('O ficheiro não contém pedidos. Exporta um período com vendas.');
 const missing=['Id','Financial Status','Created at'].filter(name=>!header.includes(name));
 if(missing.length)throw new Error('Confirma que exportaste os pedidos da Shopify. Faltam colunas no CSV — '+missing.join(', ')+'.');
 const relevant=header.filter(Boolean);
 if(new Set(relevant).size!==relevant.length)throw new Error('Há colunas repetidas no CSV. Usa a exportação original.');
 const timeColumns=header.filter(key=>deliveryTimeLabels.includes(deliveryTimeKey(key)));
 const groups=[];
 for(const [index,cells] of rows.entries()){
  const line=index+2;
  if(cells.length!==header.length)fail(line,'Número de colunas inesperado. Exporta novamente o ficheiro.');
  const row=Object.fromEntries(header.map((key,i)=>[key,cells[i]]));
  if(row.Currency && row.Currency.toUpperCase()!=='MZN')fail(line,'A moeda do pedido não é MZN. Confirma a moeda da loja.');
  if(!row.Id){
   const previous=groups.at(-1);
   if(!row.Name || row.Name!==previous?.order.name || !row['Lineitem name'] || row.Subtotal || row['Financial Status'])
    fail(line,'Falta o Id da Shopify. Um produto adicional deve pertencer ao pedido anterior.');
   previous.items.push(row);
   if(row['Lineitem properties'])previous.order.line_items.push({properties:attributes(row['Lineitem properties'])});
   continue;
  }
  if(!/^[1-9]\d{0,29}$/.test(row.Id))fail(line,'Id da Shopify inválido. Não abras o ficheiro numa folha de cálculo antes de o importar.');
  const day=row['Created at'].slice(0,10);
  if(!validDay(day))fail(line,'A data de criação é inválida.');
  if(!row['Financial Status'])fail(line,'Falta o estado de pagamento.');
  const address={
   name:row['Shipping Name']?.replace(/\s*-\s*$/,'') || '',
   phone:row['Shipping Phone'] || row.Phone || '',
   address1:row['Shipping Address1'] || row['Shipping Street'] || '',
   city:row['Shipping City'] || '',
   province:row['Shipping Province Name'] || row['Shipping Province'] || ''
  };
  const note_attributes=attributes(row['Note Attributes']);
  for(const key of timeColumns)if(row[key])note_attributes.push({key,value:row[key]});
  const order={id:row.Id,name:row.Name || '',day,shipping_address:address,note_attributes,note:row.Notes,
   line_items:[{properties:attributes(row['Lineitem properties'])}]};
  groups.push({order,line,items:[row]});
 }
 const distinct=new Map();
 let duplicates=0;
 for(const group of groups){
  const previous=distinct.get(group.order.id);
  if(previous){
   if(JSON.stringify(previous.items)!==JSON.stringify(group.items))fail(group.line,'O mesmo Id aparece com dados diferentes. Confirma o pedido na Shopify.');
   duplicates++;
  }else distinct.set(group.order.id,group);
 }
 return {groups:[...distinct.values()],duplicates};
}
function lines({items,line}){
 const total=cents(items[0].Subtotal,line);
 const result=items.map((row,index)=>{
  const product=row['Lineitem name'],quantity=Number(row['Lineitem quantity']);
  if(!product || !Number.isSafeInteger(quantity) || quantity<1)fail(line+index,'Falta o produto ou a quantidade não é um número inteiro positivo.');
  const amount=items.length===1?total:cents(row['Lineitem price'],line+index)*quantity-cents(row['Lineitem discount'] || '0',line+index);
  return {product,quantity,amount};
 });
 if(result.some(item=>item.amount<0) || result.reduce((sum,item)=>sum+item.amount,0)!==total)
  fail(line,'A soma dos produtos não coincide com o subtotal. Usa a sincronização da Shopify para este pedido.');
 return result;
}
function mergeCSV(old,source,details){
 const status=source.status==='pendente'?(old.panelConfirmed?'concluido':old.status==='remarcado'?'remarcado':'pendente'):source.status;
 const fillTime=!old.horario && !old.horarioPreferencia && !old.reagendamentos?.length && (details.horario || details.horarioPreferencia);
 return {...old,status,panelConfirmed:status!=='cancelado' && old.panelConfirmed===true,
  shopifyFinancialStatus:source.shopifyFinancialStatus,shopifyFulfillmentStatus:source.shopifyFulfillmentStatus || old.shopifyFulfillmentStatus || '',
  ...(source.shopifyOrderName?{shopifyOrderName:source.shopifyOrderName}:{}),
  ...(fillTime?{horario:details.horario,horarioPreferencia:details.horarioPreferencia}:{}),
  ...(!old.noteEdited && !old.descricao?.trim() && source.descricao?{descricao:source.descricao}:{}),
  ...(!old.local && details.local?{local:details.local}:{}),
  ...(!old.provincia && details.provincia?{provincia:details.provincia}:{}),
  contacto:old.contacto?appendAlternateContact(old.contacto,details.alternativo):details.displayContact
 };
}
export function planImport(file,mapping,sales,products){
 validateMap(mapping);
 const ids=new Set(sales.map(row=>row.id)),existing=new Map();
 sales.forEach((row,index)=>{
  if(!row.shopifyOrderId)return;
  const id=String(row.shopifyOrderId);
  if(!existing.has(id))existing.set(id,[]);
  existing.get(id).push(index);
 });
 const resolve=productResolver(products),known=new Set(products.map(product=>normalizeProduct(product.nome)));
 const records=sales.slice(),unknown=new Set(),preview=[];
 let created=0,updated=0,unchanged=0,missingPhone=0,missingPlace=0,missingTime=0;
 for(const group of file.groups){
  const {order,line,items}=group,row=items[0],details=checkoutDetails(order,mapping);
  const financial=row['Financial Status'].toLowerCase(),fulfilment=(row['Fulfillment Status'] || '').toLowerCase();
  const source={
   shopifyOrderId:order.id,...(order.name?{shopifyOrderName:order.name}:{}),
   shopifyFinancialStatus:financial,shopifyFulfillmentStatus:fulfilment,
   status:csvOrderStatus(financial,fulfilment,row['Cancelled at']),descricao:row.Notes || ''
  };
  const oldIndices=existing.get(order.id);
  const save=record=>{
   try{return validateRecord('vendas',record);}
   catch(error){fail(line,error.message);}
  };
  let first;
  if(oldIndices){
   let changed=false;
   for(const index of oldIndices){
    const old=sales[index],next=mergeCSV(old,source,details);
    if(Object.keys(next).some(key=>old[key]!==next[key])){records[index]=save(next);updated++;changed=true;}
   }
   if(!changed)unchanged++;
   first=records[oldIndices[0]];
  }else{
   const productLines=lines(group);
   first=records.length;
   for(const [index,item] of productLines.entries()){
    const id='csv_'+order.id+'_'+index;
    if(ids.has(id))fail(line,'O identificador coincide com outro registo. Confirma o histórico antes de importar.');
    const produto=resolve(item.product);
    if(!known.has(normalizeProduct(produto)))unknown.add(produto);
    const record={...source,id,panelConfirmed:false,fonte:'04.SHOPIFY',delivery:'',comissao:0,produto,quantidade:item.quantity,valor:item.amount/100,
     data:order.day,mes:order.day.slice(0,7),semana:'semana'+Math.min(4,Math.ceil(Number(order.day.slice(8))/7)),
     contacto:details.displayContact,provincia:details.provincia,local:details.local,horario:details.horario,horarioPreferencia:details.horarioPreferencia};
    records.push(save(captureSaleCost(record,products)));
   }
   first=records[first];
   created++;
  }
  if(!/\d{7}/.test(String(first.contacto || '').replace(/\D/g,'')))missingPhone++;
  if(!first.local)missingPlace++;
  if(!first.horario && !first.horarioPreferencia)missingTime++;
  preview.push({order,record:first,existing:Boolean(oldIndices)});
 }
 return {records,created,updated,unchanged,missingPhone,missingPlace,missingTime,unknown:[...unknown],preview,duplicates:file.duplicates};
}
