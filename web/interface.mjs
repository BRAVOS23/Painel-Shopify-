import {fillContextHelp} from './context-help.mjs';
import {completedSale} from './sales.mjs';

const $=id=>document.getElementById(id);
const paths={
 resumo:'M3 3h7v8H3zM14 3h7v5h-7zM3 15h7v6H3zM14 12h7v9h-7z',
 pedidos:'M5 5h14l2 16H3zM9 9V5a3 3 0 0 1 6 0v4',
 produtos:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v4',
 resultados:'M3 3v18h18M8 16v-5m5 5V5m5 11V8',
 ajuda:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12.4 12 14m0 3h.01',
 loja:'M3 10l2-7h14l2 7a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M5 13v8h14v-8m-9 8v-5h4v5',
 conta:'M4 21a8 7 0 0 1 16 0M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 ligar:'M9 14a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2m4 5a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2',
 guia:'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15',
 lua:'M20 14A9 9 0 0 1 10 3a9.5 9.5 0 1 0 10 11Z',
 calendario:'M3 5h18v16H3zM8 3v4m8-4v4M3 10h18M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1',
 seta:'M4 12h16m-6-6 6 6-6 6',
 ver:'M9 6l6 6-6 6',
 aberto:'M12 6v6l4 2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
 feito:'M8 12l3 3 5-6M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
 receita:'M19 8V4L5 5a2 2 0 0 0 0 4h16v11H5q-2 0-2-2V7m18 5h-5a2 2 0 0 0 0 4h5',
 lucro:'M3 17l6-6 4 4 8-9M14 6h7v7',
 lista:'M8 5h13M8 12h13M8 19h13M3 5h.3M3 12h.3M3 19h.3',
 entrega:'M5 17H2V5h12v12H9m5-9h4l4 5v4h-2m-4 0h-2M9 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0m11 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 mais:'M5 12h14M12 5v14',
 lupa:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 copiar:'M8 8h13v13H8zM4 15H3V3h12v1',
};
export const icon=name=>'<svg class="ui-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';

const months='Janeiro Fevereiro Março Abril Maio Junho Julho Agosto Setembro Outubro Novembro Dezembro'.split(' ');
export const monthName=iso=>months[Number(iso?.slice(5,7))-1] || '';

// Count a Shopify order once, even if it has several products or inconsistent line states.
export function orderGroups(rows){
 const orders=new Map();
 for(const row of rows){
  const key=row.shopifyOrderId || row.id;
  const group=completedSale(row)?0:['pendente','remarcado'].includes(row.status)?1:row.status==='cancelado'?2:3;
  orders.set(key,orders.has(key) && orders.get(key)!==group?3:group);
 }
 const counts=[0,0,0,0];
 for(const group of orders.values())counts[group]++;
 return counts;
}
export function renderBreakdown(rows,month){
 $('monthCaption').textContent=monthName(month)+' '+month.slice(0,4);
 const counts=orderGroups(rows),total=counts.reduce((sum,n)=>sum+n,0);
 const labels=['Concluídos','Em aberto','Cancelados','Por confirmar'];
 const stops=[],legend=[];
 let start=0;
 counts.forEach((count,i)=>{
  const colour='var(--segment-'+i+')',end=start+(total?count/total*100:0);
  if(count)stops.push(colour+' '+start+'% '+end+'%');
  if(i!==3 || count)legend.push('<li><i style="background:'+colour+'"></i>'+labels[i]+'<strong>'+count+'</strong></li>');
  start=end;
 });
 const host=$('summaryBreakdown');
 host.innerHTML='<div class="order-ring"><div><strong>'+total+'</strong><span>'+(total===1?'pedido':'pedidos')+'</span></div></div><ul>'+legend.join('')+'</ul>';
 if(total)host.firstElementChild.style.background='conic-gradient('+stops.join(',')+')';
}

// Keep the back button useful without storing customer data or changing OAuth URLs.
function navigationHistory(onChange){
 const destinations={Resumo:'tabBtnResumo',Produtos:'tabBtnProdutos',entregas:'subnavVendasEntregas',
  pedidos:'subnavVendasPedidos',relatorios:'subnavVendasRelatorios',novo:'ordersNewOrder',
  resultados:'subnavMetResultados',gastos:'subnavMetGastos'};
 let active=false;
 const current=()=>$('secVendas').classList.contains('active')?$('secVendas').dataset.view:
  $('secMetricas').classList.contains('active')?($('subnavMetGastos').classList.contains('active')?'gastos':'resultados'):
  $('secProdutos').classList.contains('active')?'Produtos':'Resumo';
 const observer=new MutationObserver(()=>{
  const page=current();
  if(!active || page===history.state?.painel || !Object.hasOwn(destinations,page))return;
  history.pushState({painel:page},'');
  onChange();
 });
 for(const id of [...Object.values(destinations),'secMetricas','secVendas'])observer.observe($(id),{attributes:true,attributeFilter:['class']});
 window.addEventListener('popstate',event=>{
  const page=event.state?.painel;
  if(!active || !Object.hasOwn(destinations,page))return;
  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  const btn=$(destinations[page]);
  if(btn.closest('#secVendas'))window.switchMain('vendas');
  if(btn.closest('#secMetricas'))window.switchMain('metricas');
  btn.click();
  onChange();
 });
 return enabled=>{
  if(enabled && !active){
   history.replaceState({...history.state,painel:current()},'');
   history.scrollRestoration='manual';
  }
  active=enabled;
 };
}

export function initWorkspace(){
 const top=document.querySelector('header.top');
 const rail=document.createElement('div');
 rail.className='workspace-rail';
 rail.innerHTML='<span class="rail-label">Menu</span><div class="rail-tools"><span class="rail-label">Acesso rápido</span>'+
  '<button id="railLinks">'+icon('ligar')+'Integrações</button><button id="railGuide">'+icon('guia')+'Primeiros passos</button></div>'+
  '<button id="railTheme">'+icon('lua')+'Alternar tema</button>';
 rail.prepend(top.querySelector('.brand'));
 rail.querySelector('.rail-tools').before(top.querySelector('.maintabs'));
 top.prepend(rail);
 const name=document.createElement('div');
 name.className='workspace-name';
 name.innerHTML=icon('loja')+'<strong></strong>';
 rail.after(name);
 const setName=text=>name.lastElementChild.textContent=text || 'O meu negócio';
 window.addEventListener('business-renamed',event=>setName(event.detail));
 const help=document.createElement('button');
 help.id='areaHelp';
 help.setAttribute('aria-label','Ajuda desta página');
 help.setAttribute('aria-expanded','false');
 help.innerHTML=icon('ajuda')+'<span>Ajuda</span>';
 $('accountMenuButton').before(help);
 const closeHelp=()=>{
  for(const detail of document.querySelectorAll('.area-guide[open]:not(#firstSteps)'))detail.open=false;
  help.setAttribute('aria-expanded','false');
 };
 help.onclick=()=>{
  const detail=document.querySelector('.section.active .area-guide:not(#firstSteps)');
  if(!detail)return;
  if(!detail.open)fillContextHelp(detail,closeHelp,showGuide);
  help.setAttribute('aria-controls',detail.id);
  detail.open=!detail.open;
  help.setAttribute('aria-expanded',String(detail.open));
  if(detail.open){
   detail.querySelector('summary').focus({preventScroll:true});
   window.scrollTo({top:0,behavior:'instant'});
  }
 };
 const guide=$('firstSteps');
 const showGuide=()=>{
  closeHelp();
  if(!$('secResumo').classList.contains('active'))$('tabBtnResumo').click();
  guide.open=true;
  guide.querySelector('summary').focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
 };
 for(const detail of document.querySelectorAll('.area-guide:not(#firstSteps)')){
  detail.ontoggle=()=>{
   if(!detail.open && !document.querySelector('.context-guide[open]'))help.setAttribute('aria-expanded','false');
  };
 }
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && !document.querySelector('dialog[open]') && document.querySelector('.context-guide[open]')){
   closeHelp();help.focus({preventScroll:true});
  }
 });
 $('railGuide').onclick=showGuide;
 $('railTheme').onclick=()=>$('themeToggleBtn').click();
 $('railLinks').onclick=()=>$('summaryConnections').click();
 $('monthList').onclick=()=>{
  $('vendaBusca').value='';
  $('filtroStatus').value='todos';
  window.navigateOrders($('summaryMonth').value);
  $('subnavVendasPedidos').click();
 };
 for(const month of [$('summaryMonth'),$('mesVendasEditor')]){
  month.onclick=()=>{try{month.showPicker?.();}catch{/* Use the browser's native controls. */}};
  month.parentElement.insertAdjacentHTML('afterbegin',icon('calendario'));
 }
 $('prevSalesMonth').innerHTML=icon('ver');
 $('nextSalesMonth').innerHTML=icon('ver');
 document.querySelector('.product-toolbar .btn-primary')?.insertAdjacentHTML('afterbegin',icon('mais'));
 for(const [id,glyph] of [['metReceita','receita'],['metLucroLiquido','lucro']]){
  $(id).parentElement.querySelector('.k').insertAdjacentHTML('afterbegin',icon(glyph));
 }
 $('summaryNewOrder').querySelector('span').remove();
 const icons={tabBtnResumo:'resumo',tabBtnVendas:'pedidos',tabBtnProdutos:'produtos',tabBtnMetricas:'resultados',
  accountMenuButton:'conta',copyBusinessUid:'copiar',summaryNewOrder:'mais',summaryReschedule:'calendario',summaryProducts:'produtos',
  summaryConnections:'ligar',subnavVendasEntregas:'entrega',subnavVendasPedidos:'lista',subnavVendasRelatorios:'resultados',
  ordersNewOrder:'mais',subnavMetResultados:'lucro',subnavMetGastos:'receita',registerExpense:'mais',linkShopifyProducts:'ligar'};
 for(const [id,glyph] of Object.entries(icons))$(id)?.insertAdjacentHTML('afterbegin',icon(glyph));
 for(const button of document.querySelectorAll('.summary-action'))button.lastElementChild.innerHTML=icon('ver');
 $('monthList').insertAdjacentHTML('beforeend',icon('seta'));
 const chips=['aberto','feito','receita','lucro'];
 document.querySelectorAll('.stat-label').forEach((label,i)=>{if(chips[i])label.insertAdjacentHTML('afterbegin',icon(chips[i]));});
 for(const id of ['produtosBusca','pedidosBusca']){
  const input=$(id);
  if(!input)continue;
  input.placeholder=id==='produtosBusca'?'Pesquisar produto':'Pesquisar nome, telefone ou nota';
  const holder=document.createElement('div');
  holder.className='search-field';
  holder.innerHTML=icon('lupa');
  input.before(holder);
  holder.append(input);
  input.setAttribute('aria-label',id==='produtosBusca'?'Pesquisar produto':'Pesquisar pedido');
 }
 const historyActive=navigationHistory(closeHelp);
 return {
  update(account){setName(account.businessName);historyActive(true);},
  reset(){setName('');historyActive(false);closeHelp();}
 };
}
