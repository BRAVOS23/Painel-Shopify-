import {productResolver,normalizeProduct} from './catalog.mjs';

const $=id=>document.getElementById(id);
export function initShopifyCatalog(){
 $('pNome').insertAdjacentHTML('afterend','<small id="productNameOrigin" class="muted" hidden>Nome gerido na Shopify. Aqui editas o custo, a fotografia e o stock local.</small>');
 const button=document.createElement('button');
 button.type='button';
 button.id='linkShopifyProducts';
 button.className='btn-ghost';
 button.textContent='Ligar produtos da Shopify';
 document.querySelector('.product-toolbar').append(button);
 const dialog=document.createElement('dialog');
 dialog.className='app-dialog';
 dialog.id='shopifyCatalogDialog';
 dialog.setAttribute('aria-labelledby','shopifyCatalogTitle');
 dialog.innerHTML=`<div class="dialog-head"><h2 id="shopifyCatalogTitle">Produtos da Shopify</h2>
  <button type="button" class="dialog-close" aria-label="Fechar">×</button></div>
 <div class="dialog-body">
  <p>Escolhe os produtos a criar no painel ou associa-os ao teu catálogo. Confirma as sugestões antes de guardar.</p>
  <p class="muted">O nome acompanha a Shopify. O custo, a foto e o stock ficam no painel. As ligações guardadas não alteram a tua loja Shopify.</p>
  <div class="catalog-tools" hidden><strong id="catalogPage"></strong><button class="btn-ghost" id="catalogChooseNew">Seleccionar novos</button></div>
  <div id="catalogRemoteRows"></div>
  <p id="catalogRemoteMessage" role="status"></p>
  <div class="cloud-actions">
   <button type="button" class="btn-primary" id="catalogLinkSave" disabled>Guardar ligações</button>
   <button type="button" class="btn-ghost" id="catalogPrevPage" hidden>Anterior</button>
   <button type="button" class="btn-ghost" id="catalogNextPage" hidden>Seguinte</button>
   <button type="button" class="btn-ghost" id="catalogSettings" hidden>Abrir integrações</button>
  </div>
 </div>`;
 document.body.append(dialog);
 const records=$('catalogRemoteRows'),message=$('catalogRemoteMessage'),save=$('catalogLinkSave');
 const next=$('catalogNextPage'),prev=$('catalogPrevPage'),settings=$('catalogSettings'),choose=$('catalogChooseNew');
 let generation=0,pages=[],current=0;
 const active=version=>dialog.open && version===generation;
 const selects=()=>Array.from(records.querySelectorAll('select'));
 const bindings=()=>selects().filter(s=>s.value).map(s=>({shopifyProductId:s.dataset.remote,productId:s.value==='__new__'?null:s.value}));
 function update(){
  const choices=bindings(),ids=choices.map(b=>b.productId).filter(Boolean);
  const repeated=new Set(ids).size!==ids.length;
  save.disabled=!choices.length || repeated;
  save.textContent=choices.length?'Guardar ligações ('+choices.length+')':'Guardar ligações';
  choose.hidden=!selects().some(s=>s.querySelector('[value="__new__"]'));
  if(repeated)message.textContent='O mesmo produto do painel foi escolhido duas vezes. Revê a selecção.';
  else if(choices.length)message.textContent='Revê as ligações e guarda antes de mudar de página.';
  else message.textContent=selects().length?'Escolhe os produtos que queres ligar.':'';
 }
 function render(){
  records.replaceChildren();
  const {products:remote,after}=pages[current];
  const products=window.cloudBackend.read('produtos'),resolve=productResolver(products);
  choose.disabled=false;
  prev.hidden=current===0;
  next.hidden=!after;
  next.disabled=prev.disabled=false;
  choose.parentElement.hidden=!remote.length;
  $('catalogPage').textContent='Página '+(current+1);
  for(const item of remote){
   const label=document.createElement('label');
   label.className='catalog-pair';
   const title=document.createElement('strong');
   title.textContent=item.title;
   const linked=products.find(p=>p.shopifyProductId===item.id);
   label.append(title);
   if(linked){
    const status=document.createElement('span');
    status.textContent='Ligado a '+linked.nome;
    label.append(status);
   }else{
    const select=document.createElement('select');
    select.dataset.remote=item.id;
    select.setAttribute('aria-label','Produto do painel para '+item.title);
    const matches=products.filter(p=>normalizeProduct(p.nome)===normalizeProduct(resolve(item.title)));
    select.add(new Option('Deixar de fora',''));
    if(!matches.length)select.add(new Option('Criar no painel','__new__'));
    for(const p of products)if(!p.shopifyProductId)select.add(new Option(p.nome,p.id));
    if(matches.length===1 && !matches[0].shopifyProductId)select.value=matches[0].id;
    label.append(select);
   }
   records.append(label);
  }
  update();
  if(!remote.length)message.textContent='Não há produtos nesta página.';
  else if(!selects().length)message.textContent='Todos os produtos desta página já estão ligados.';
 }
 async function load(index){
  const version=++generation;
  save.disabled=next.disabled=prev.disabled=true;
  settings.hidden=next.hidden=prev.hidden=choose.parentElement.hidden=true;
  records.replaceChildren();
  message.textContent='A consultar a Shopify…';
  try{
   if(!window.cloudBackend.ready())throw new Error('Aguarda a gravação dos dados e volta a abrir o catálogo.');
   const page=pages[index] || await window.cloudBackend.catalogPage(index?pages[index-1].after:null);
   if(!active(version))return;
   pages[index]=page;
   current=index;
   render();
  }catch(error){
   if(!active(version))return;
   message.textContent=error.message.includes('ACCESS_DENIED')?'Volta a ligar a Shopify com permissão para consultar produtos.':error.message;
   settings.hidden=false;
   if(index){prev.hidden=prev.disabled=false;current=index;}
  }
 }
 records.onchange=update;
 choose.onclick=()=>{
  for(const select of selects())if(!select.value && select.querySelector('[value="__new__"]'))select.value='__new__';
  update();
 };
 settings.onclick=()=>{dialog.close();window.openAccountMenu('Integracoes');};
 dialog.querySelector('.dialog-close').onclick=()=>dialog.close();
 dialog.onclose=()=>{
  if(dialog.open)return;
  generation++;pages=[];records.replaceChildren();message.textContent='';
 };
 button.onclick=()=>{pages=[];dialog.showModal();void load(0);};
 function turn(delta){
  if(bindings().length && !window.confirm('Há ligações por guardar. Mudar de página e descartar a selecção?'))return;
  void load(current+delta);
 }
 next.onclick=()=>turn(1);
 prev.onclick=()=>turn(-1);
 save.onclick=async()=>{
  const items=bindings(),version=generation;
  if(!items.length || save.disabled)return;
  save.disabled=next.disabled=prev.disabled=choose.disabled=true;
  for(const select of selects())select.disabled=true;
  message.textContent='A guardar…';
  try{
   const result=await window.cloudBackend.linkCatalog(items);
   if(!active(version))return;
   if(result.busy){message.textContent='Já existe uma actualização em curso. Tenta novamente.';return;}
   $('produtosBusca').value='';
   window.renderProdutosView();
   render();
   message.textContent=(result.count===1?'1 produto ligado.':result.count+' produtos ligados.')+
    (items.some(item=>!item.productId)?' Abre os novos produtos para definir o custo e o stock.':' Mantivemos o custo e o stock do painel.');
  }catch(error){if(active(version))message.textContent=error.message;}
  finally{
   if(active(version)){
    for(const select of selects())select.disabled=false;
    save.disabled=!bindings().length;
    next.disabled=prev.disabled=choose.disabled=false;
   }
  }
 };
}
