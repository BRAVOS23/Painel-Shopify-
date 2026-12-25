import {icon} from './interface.mjs';
import {normalizeProduct} from './catalog.mjs';
import {deliveryTimeFields} from './orders.mjs';

const $=id=>document.getElementById(id);
const value=id=>$(id).value.trim();
const field=id=>$(id).closest('.field');
const amount=new Intl.NumberFormat('pt-PT',{minimumFractionDigits:2,maximumFractionDigits:2});
const row=(name,label)=>'<div>'+icon(name)+'<span id="'+label+'"></span></div>';

export function initOrderEditor(){
 const form=$('vendaForm'),holder=form.parentElement;
 const group=(id,label,glyph,fields)=>{
  const section=document.createElement('section');
  section.className='editor-block';
  section.setAttribute('aria-labelledby',id);
  section.innerHTML='<h3 id="'+id+'">'+icon(glyph)+label+'</h3>';
  section.append(...fields.map(field));
  return section;
 };
 const blocks=document.createElement('div');
 blocks.className='order-sections';
 const details=document.createElement('details');
 details.className='form-secondary';
 details.id='orderExtraFields';
 details.innerHTML='<summary>'+icon('entrega')+'Origem, nota e entregador'+icon('ver')+'</summary><div class="secondary-fields"></div>';
 details.lastElementChild.append(...['vFonte','vStatus','vDescricao','vDelivery','vComissao'].map(field));
 details.querySelector('#vStatus').insertAdjacentHTML('afterend','<small id="shopifyEditStatusHelp" class="muted" hidden>Para actualizar também a Shopify, usa Concluir ou Cancelar no pedido.</small>');
 blocks.append(group('orderCustomerTitle','Cliente e entrega','conta',['vContacto','vLocal','vProvincia','vData','vHorario']),
  group('orderItemsTitle','Produto e valor','produtos',['vProduto','vQuantidade','vValor','vGrupo']),details);
 const preview=document.createElement('aside');
 preview.setAttribute('aria-labelledby','orderOverviewTitle');
 preview.className='order-preview';
 preview.innerHTML='<h3 id="orderOverviewTitle">Resumo do pedido</h3><div class="order-receipt">'+
  row('conta','previewContact')+row('loja','previewAddress')+row('calendario','previewWhen')+row('produtos','previewItem')+
  '</div><div class="collect-amount"><span id="previewCaption">A cobrar na entrega</span><strong id="previewValue"></strong></div>';
 preview.append(field('vendaSubmitBtn'),$('vendaMsg'));
 form.replaceChildren(blocks,preview);
 holder.classList.add('order-studio');
 $('vContacto').required=true;
 for(const id of ['vContacto','vLocal','vProduto','vProvincia','vDelivery'])$(id).maxLength=4000;
 $('vQuantidade').inputMode='numeric';
 $('vHorario').setAttribute('aria-describedby','timeFeedback');
 $('vHorario').insertAdjacentHTML('afterend','<small id="timeFeedback" hidden></small>');
 $('vProduto').insertAdjacentHTML('afterend','<small id="orderStock" hidden></small>');
 $('vProduto').before(Object.assign(document.createElement('button'),{
  type:'button',id:'orderAddProduct',textContent:'+ Criar produto'
 }));
 $('vProvincia').setAttribute('list','provinceList');
 const provinces=document.createElement('datalist');
 provinces.id='provinceList';
 for(const name of ['Maputo','Cidade de Maputo','Gaza','Inhambane','Sofala','Manica','Tete','Zambézia','Nampula','Niassa','Cabo Delgado'])provinces.append(new Option(name,name));
 form.append(provinces);
 let returnToOrder=false,matchedProduct;
 $('orderAddProduct').onclick=()=>{
  if(!window.cloudBackend.canWrite())return;
  returnToOrder=true;
  window.openProductEditor(false);
  $('pNome').value=value('vProduto');
  if($('pNome').value)$('pCusto').focus();
 };
 $('productDialog').addEventListener('close',()=>{if(!$('productDialog').open)returnToOrder=false;});
 window.onCatalogProductSaved=nome=>{
  $('produtosBusca').value='';
  if(!returnToOrder)return;
  $('vProduto').value=nome;
  returnToOrder=false;
  requestAnimationFrame(()=>{updateProduct();update();$('vQuantidade').focus();});
 };
 function updateProduct(){
  const key=normalizeProduct(value('vProduto'));
  matchedProduct=key?window.cloudBackend.orderProduct(key):null;
  $('orderAddProduct').hidden=!!matchedProduct;
 }
 function update(){
  const qty=Number(value('vQuantidade')) || 1,stock=$('orderStock');
  const time=deliveryTimeFields(value('vHorario')),hint=$('timeFeedback');
  hint.hidden=!time.horarioPreferencia;
  hint.textContent=hint.hidden?'':'Será guardado como preferência de horário.';
  const date=$('dpVData').querySelector('.daterange-trigger-label')?.textContent;
  $('previewWhen').textContent=(date || 'Escolhe a data')+' · '+(time.horario || time.horarioPreferencia || 'Hora por combinar');
  $('previewContact').textContent=value('vContacto') || 'Contacto do cliente';
  $('previewAddress').textContent=[value('vLocal'),value('vProvincia')].filter(Boolean).join(', ') || 'Local por indicar';
  $('previewItem').textContent=qty+' × '+(value('vProduto') || 'Produto por indicar');
  const status=value('vStatus'),cancelled=status==='cancelado';
  $('previewCaption').textContent=cancelled?'Pedido cancelado':status==='concluido'?'Valor recebido':'A cobrar na entrega';
  $('previewValue').textContent=amount.format(cancelled?0:Number(value('vValor')) || 0)+' MT';
  stock.hidden=!value('vProduto');
  const low=matchedProduct?.automatic && qty>matchedProduct.units && !cancelled && !$('newOrderGroup').hidden;
  stock.dataset.warning=String(Boolean(low));
  stock.textContent=matchedProduct?(low?'Stock insuficiente · ':'')+matchedProduct.units+' un. em stock':'Sem ligação ao catálogo. Podes registar o produto agora.';
 }
 const refresh=()=>{updateProduct();update();};
 form.addEventListener('input',event=>{if(event.target.id==='vProduto')updateProduct();update();});
 form.addEventListener('reset',()=>queueMicrotask(refresh));
 new MutationObserver(update).observe($('dpVData'),{subtree:true,childList:true});
 new MutationObserver(refresh).observe($('orderEditorTitle'),{childList:true});
 new MutationObserver(()=>{if($('vendasViewNovo').classList.contains('active'))refresh();}).observe($('vendasViewNovo'),{attributes:true,attributeFilter:['class']});
 details.addEventListener('invalid',()=>{details.open=true;},true);
 update();
}

export function initProductPhoto(){
 const file=$('pFoto'),image=$('pFotoPreview'),drop=$('photoDrop'),notice=$('photoNotice'),save=$('produtoSubmitBtn');
 let generation=0,photo='',busy=false;
 function show(data){
  photo=data || '';
  image.hidden=!photo;
  if(photo)image.src=photo;else image.removeAttribute('src');
  $('photoRemove').hidden=!photo;
  $('choosePhoto').textContent=photo?'Trocar foto':'Escolher foto';
  $('photoSymbol').hidden=!!photo;
 }
 function status(loading,text='',error=false){
  busy=loading;
  if(loading)save.disabled=true;
  else if(!save.dataset.accessDisabled)save.disabled=false;
  drop.setAttribute('aria-busy',String(loading));
  notice.textContent=text;
  notice.dataset.error=String(error);
 }
 function reset(data){
  generation++;
  status(false);
  file.value='';
  show(data);
 }
 async function choose(item){
  if(!item || file.disabled)return;
  const id=++generation;
  file.value='';
  status(true,'A preparar a foto…');
  let bitmap;
  try{
   if(!['image/png','image/jpeg','image/webp'].includes(item.type))throw new Error('Escolhe uma imagem JPG, PNG ou WebP.');
   if(item.size>10*1024*1024)throw new Error('Escolhe uma imagem até 10 MB.');
   bitmap=await createImageBitmap(item);
   if(id!==generation)return;
   const scale=Math.min(1,480/Math.max(bitmap.width,bitmap.height));
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));
   canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const context=canvas.getContext('2d');
   context.fillStyle='white';
   context.fillRect(0,0,canvas.width,canvas.height);
   context.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL('image/jpeg',.8);
   if(!data.startsWith('data:image/jpeg;base64,') || data.length>550000)throw new Error('Escolhe uma foto mais pequena.');
   show(data);
   status(false,'Foto pronta para guardar.');
  }catch(error){
   if(id===generation)status(false,error instanceof DOMException?'Não foi possível ler a foto. Tenta outra imagem.':error.message,true);
  }finally{bitmap?.close();}
 }
 file.onchange=()=>choose(file.files[0]);
 $('choosePhoto').onclick=()=>file.click();
 $('photoRemove').onclick=()=>reset('');
 drop.ondragover=event=>{event.preventDefault();drop.classList.add('dragging');};
 drop.ondragleave=()=>drop.classList.remove('dragging');
 drop.ondrop=event=>{event.preventDefault();drop.classList.remove('dragging');choose(event.dataTransfer.files[0]);};
 $('produtoForm').addEventListener('reset',()=>reset(''));
 return {reset,get data(){return photo;},get busy(){return busy;}};
}
