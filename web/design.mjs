// Os destinos e as propriedades são definidos pelo painel. A configuração
// partilhada pelas lojas pode substituir apenas textos e escolhas desta lista.
export const designGroups={
 menu:'Marca e navegação',summary:'Resumo',order:'Novo pedido',fields:'Campos do pedido',hints:'Exemplos de preenchimento'
};
export const designFields={
 name:['menu','Painel do Negócio','.workspace-rail .brand h1',22],
 home:['menu','Resumo','#tabBtnResumo',14],
 orders:['menu','Pedidos','#tabBtnVendas',14],
 products:['menu','Produtos','#tabBtnProdutos',14],
 results:['menu','Resultados','#tabBtnMetricas',14],
 overview:['summary','Visão geral','.summary-heading h2',32],
 newOrder:['summary','Novo pedido','#summaryNewOrder, #ordersNewOrder',18],
 open:['summary','Pedidos em aberto','.summary-stat:has(#summaryOpen) .stat-label',30],
 done:['summary','Entregas concluídas','.summary-stat:has(#summaryDone) .stat-label',30],
 revenue:['summary','Receita de entregas','.summary-stat:has(#summaryRevenue) .stat-label',30],
 profit:['summary','Lucro estimado','.summary-stat:has(#summaryProfit) .stat-label',30],
 upcoming:['summary','Próximas entregas','.summary-worklist h2',32],
 breakdown:['summary','Estado dos pedidos','.summary-breakdown h2',32],
 shortcuts:['summary','Acções rápidas','.summary-shortcuts h2',32],
 rescheduled:['summary','Pedidos remarcados','#summaryReschedule span:first-of-type',32],
 catalog:['summary','Ver produtos e stock','#summaryProducts span:first-of-type',32],
 connections:['summary','Gerir Shopify e Meta Ads','#summaryConnections span:first-of-type',32],
 customerTitle:['order','Cliente e entrega','#orderCustomerTitle',36],
 itemsTitle:['order','Produto e valor','#orderItemsTitle',36],
 overviewTitle:['order','Resumo do pedido','#orderOverviewTitle',36]
};
const orderLabels={
 vContacto:['Contacto (nome e número)','Ex. Felizarda 865460006'],
 vLocal:['Local de entrega','Ex. Fomento, Matola'],
 vProvincia:['Província','Ex. Maputo'],
 vData:['Data'],vHorario:['Hora de entrega','Ex. 13h'],
 vGrupo:['Grupo de entrega'],vProduto:['Produto','Ex. Mochila'],
 vQuantidade:['Quantidade'],vValor:['Valor do pedido (MT)'],
 vFonte:['Origem do pedido'],vDescricao:['Nota','Ex. Ligar antes de chegar'],
 vDelivery:['Nome do entregador','Ex. Dulcídio'],
 vComissao:['Custo de entrega por pedido (MT)'],vStatus:['Estado do pedido']
};
for(const [id,[label,example]] of Object.entries(orderLabels)){
 designFields[id]=['fields',label,'#vendaForm label[for="'+id+'"]',42];
 if(example)designFields[id+'Hint']=['hints',example,'#'+id,68];
}

export const designOptions={
 palette:{jade:'Jade e menta',ocean:'Azul oceano',plum:'Ameixa e lilás'},
 mark:{parcel:'Encomenda',bag:'Saco de compras',bars:'Gráfico'},
 typeface:{default:'Padrão do painel',system:'Sistema',classic:'Títulos clássicos',humanist:'Humanista'},
 corners:{default:'Padrão do painel',square:'Discretos',round:'Arredondados'}
};
export const defaultDesign={palette:'jade',mark:'parcel',typeface:'default',corners:'default',accent:'',text:{},revision:0};
export const accentPattern=/^#[0-9a-f]{6}$/i;
const plain=value=>value && typeof value==='object' && !Array.isArray(value);
function invalid(message='Tema inválido.'){
 throw Object.assign(new Error(message),{status:400});
}
export function checkedDesign(input){
 if(!plain(input) || !Object.keys(input).every(key=>Object.hasOwn(defaultDesign,key)) ||
    !Number.isSafeInteger(input.revision) || input.revision<0 ||
    !Object.hasOwn(input,'palette') || !Object.hasOwn(input,'mark'))invalid();
 const data={...defaultDesign,...input};
 for(const [key,options] of Object.entries(designOptions)){
  if(typeof data[key]!=='string' || !Object.hasOwn(options,data[key]))invalid();
 }
 if(typeof data.accent!=='string' || (data.accent && !accentPattern.test(data.accent)))invalid('A cor deve ter 6 algarismos hexadecimais.');
 if(!plain(data.text))invalid();
 const text={};
 for(const [key,raw] of Object.entries(data.text)){
  if(!Object.hasOwn(designFields,key) || typeof raw!=='string')invalid();
  const [,label,,limit]=designFields[key];
  const value=raw.trim().normalize('NFC');
  if(!value || raw.length>limit || /[<>\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(raw))
   invalid('Revê o texto de “'+label+'”. Usa até '+limit+' caracteres, sem código nem quebras de linha.');
  if(value!==label)text[key]=value;
 }
 for(const group of ['menu','fields']){
  const names=new Set();
  for(const [key,[section,label]] of Object.entries(designFields)){
   if(section!==group || key==='name')continue;
   const name=(text[key] || label).toLowerCase().replace(/\s+/g,' ');
   if(names.has(name))invalid('Escolhe nomes diferentes para cada opção de '+designGroups[group]+'.');
   names.add(name);
  }
 }
 return {...data,accent:data.accent.toLowerCase(),text};
}

// Aproxima a cor de preto ou branco até ter contraste nos dois modos.
function blend(hex,target,amount){
 return '#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*(1-amount)+target*amount).toString(16).padStart(2,'0')).join('');
}
export function luminance(hex){
 const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
  .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
 return r*.2126+g*.7152+b*.0722;
}
export function accentColors(hex){
 if(!accentPattern.test(hex))return {};
 let light=hex,dark=hex;
 for(let i=1;i<=20 && luminance(light)>.125;i++)light=blend(hex,0,i/20);
 for(let i=1;i<=20 && luminance(dark)<.5;i++)dark=blend(hex,255,i/20);
 return {light,dark,lightDeep:blend(light,0,.22),darkDeep:blend(dark,255,.25),
  lightSoft:blend(light,255,.91),darkSoft:blend(dark,0,.24),rail:blend(light,0,.63),railTop:blend(light,0,.32),
  bright:blend(dark,255,.36)};
}
