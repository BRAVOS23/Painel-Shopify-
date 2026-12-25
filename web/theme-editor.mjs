import {accentColors,checkedDesign,defaultDesign,designFields,designGroups,designOptions} from './design.mjs';
import {symbol} from './brand.mjs';

const swatches={jade:'#00775a',ocean:'#155b93',plum:'#694399'};
const optionList=items=>Object.entries(items).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('');
const themeTab=(id,text)=>'<button type="button" data-part="'+id+'" aria-pressed="false">'+text+'</button>';
const sampleText=(id,tag='span')=>'<'+tag+' data-sample="'+id+'"></'+tag+'>';
const cards=['open','done','revenue','profit'];
const sampleFields=(ids)=>ids.map(id=>'<div>'+sampleText(id,'strong')+sampleText(id+'Hint')+'</div>').join('');

// As prévias contam apenas com exemplos incluídos no painel.
export function initThemeEditor({section,request,feedback}){
 section.innerHTML=`
 <div class="theme-head">
  <div><strong id="themeVersion">Tema da plataforma</strong><p>As alterações publicadas chegam a todas as lojas na próxima entrada.</p></div>
  <div class="cloud-actions"><button type="button" id="discardTheme">Descartar</button>
  <button id="publishTheme" type="submit" class="btn-primary" form="appearance">Publicar nas lojas</button></div>
 </div>
 <div class="design-grid">
  <form id="appearance" class="inspector" autocomplete="off">
   <div class="theme-parts">${themeTab('style','Estilo')}${themeTab('words','Textos')}</div>
   <div id="themeStyle">
    <h2>Identidade visual</h2>
    <label>Paleta<select id="palette">${optionList(designOptions.palette)}</select></label>
    <div class="swatches" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <label class="check-line"><input type="checkbox" id="useAccent"> Escolher outra cor</label>
    <div id="colourControls" hidden>
     <div><input id="customAccent" type="color" aria-label="Escolher uma cor"><input id="accentCode" aria-label="Cor hexadecimal" maxlength="7" spellcheck="false"></div>
     <p>Ajustamos o contraste para preservar a leitura em ambos os modos.</p>
    </div>
    <label>Símbolo<select id="mark">${optionList(designOptions.mark)}</select></label>
    <label>Tipo de letra<select id="typeface">${optionList(designOptions.typeface)}</select></label>
    <label>Cantos de campos e blocos<select id="corners">${optionList(designOptions.corners)}</select></label>
   </div>
   <div id="themeWords" hidden>
    <label>O que queres alterar?<select id="wordGroup">${optionList(designGroups)}</select></label>
    <p>Deixa o campo vazio para usar o texto original. Os cálculos e os dados das lojas mantêm-se.</p>
    <div id="themeInputs"></div>
   </div>
   <button type="button" id="defaultTheme">Repor tema original</button>
  </form>
  <div class="design-stage">
   <div class="preview-tools">
    <label>Pré-visualização<select id="previewPage"><option value="summary">Resumo</option><option value="order">Novo pedido</option></select></label>
    <div class="device-options">
     <button type="button" aria-pressed="false" id="previewMobile">Telemóvel</button>
     <button type="button" aria-pressed="false" id="previewDark">Escuro</button>
    </div>
   </div>
   <div id="themePreview">
    <div class="mock-rail"><div><i id="brandIcon"></i>${sampleText('name','strong')}</div><div class="mock-nav">${['home','orders','products','results'].map(id=>sampleText(id)).join('')}</div></div>
    <div class="mock-main">
     <div id="mockSummary">
      <div class="mock-heading">${sampleText('overview','h3')}${sampleText('newOrder')}</div>
      <div class="mock-stats">${cards.map((id,i)=>'<div>'+sampleText(id)+'<strong>'+['16','43','32 400 MT','8 950 MT'][i]+'</strong></div>').join('')}</div>
      <div class="mock-card">${sampleText('upcoming','strong')}
       <div class="mock-line"><time>09:30</time><div>Matola<small>Mochila · 1 un.</small></div><strong>1 250 MT</strong></div>
       <div class="mock-line"><time>11:00</time><div>Maputo<small>Sapatilhas · 1 un.</small></div><strong>990 MT</strong></div>
      </div>
      <div class="mock-stats">
       <div class="mock-card">${sampleText('breakdown','strong')}<div class="sample-chart"></div></div>
       <div class="mock-card quick">${sampleText('shortcuts','strong')}${['rescheduled','catalog','connections'].map(id=>sampleText(id)).join('')}</div>
      </div>
     </div>
     <div id="mockOrder" hidden>
      <div class="mock-heading">${sampleText('newOrder','h3')}</div>
      <div class="mock-card">${sampleText('customerTitle','strong')}<div class="mock-fields">${sampleFields(['vContacto','vLocal','vProvincia','vData','vHorario'])}</div></div>
      <div class="mock-card">${sampleText('itemsTitle','strong')}<div class="mock-fields">${sampleFields(['vProduto','vQuantidade','vValor','vGrupo'])}</div></div>
      <div class="mock-card"><strong>Origem, nota e entregador</strong><div class="mock-fields">${sampleFields(['vFonte','vStatus','vDescricao','vDelivery','vComissao'])}</div></div>
      <div class="mock-card">${sampleText('overviewTitle','strong')}<div class="mock-line"><span>1 unidade</span><strong>1 250 MT</strong></div></div>
     </div>
    </div>
   </div>
   <p>Exemplo com dados fictícios. Selecciona um texto da pré-visualização para o editar.</p>
  </div>
 </div>`;
 const get=id=>section.querySelector('#'+id);
 const form=get('appearance'),preview=get('themePreview'),controls=get('themeInputs');
 const active=()=>!section.hidden && !section.closest('#admin').hidden;
 const samples={vDataHint:'24/12/2026',vGrupoHint:'Semana da data escolhida',vQuantidadeHint:'1',vValorHint:'1 250,00',vFonteHint:'WhatsApp',vComissaoHint:'150,00',vStatusHint:'Pendente'};
 let published=null,dirty=false,loading=false,writing=false,session=0,read=0;
 for(const [id,[group,label,,limit]] of Object.entries(designFields)){
  const field=document.createElement('label'),input=document.createElement('input');
  input.id='word-'+id;
  input.placeholder=label;
  input.maxLength=limit;
  input.dataset.group=group;
  field.textContent=group==='hints'?designFields[id.slice(0,-4)][1]:label;
  field.append(input);
  controls.append(field);
 }
 function switchPart(part){
  get('themeStyle').hidden=part!=='style';
  get('themeWords').hidden=part!=='words';
  for(const tab of form.querySelectorAll('[data-part]'))tab.setAttribute('aria-pressed',String(tab.dataset.part===part));
 }
 for(const tab of form.querySelectorAll('[data-part]'))tab.onclick=()=>switchPart(tab.dataset.part);
 function groupChanged(){
  const group=get('wordGroup').value;
  for(const input of controls.querySelectorAll('input'))input.parentElement.hidden=input.dataset.group!==group;
  if(group!=='menu')get('previewPage').value=group==='summary'?'summary':'order';
 }
 function selectWord(id){
  switchPart('words');
  get('wordGroup').value=designFields[id][0];groupChanged();paint();
  const field=get('word-'+id);
  field.focus();field.select();
 }
 for(const output of preview.querySelectorAll('[data-sample]')){
  const key=output.dataset.sample;
  if(!Object.hasOwn(designFields,key))continue;
  output.tabIndex=0;output.setAttribute('role','button');
  output.onclick=()=>{if(!loading && !writing)selectWord(key);};
  output.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();output.click();}};
 }
 for(const id of ['previewDark','previewMobile']){
  const toggle=get(id);
  toggle.onclick=()=>{
   const enabled=toggle.getAttribute('aria-pressed')!=='true';
   toggle.setAttribute('aria-pressed',String(enabled));
   preview.classList.toggle(id==='previewDark'?'night':'narrow',enabled);
  };
 }
 function readDraft(){
  const next={...defaultDesign,text:{},revision:published?.revision || 0};
  for(const name of Object.keys(designOptions))next[name]=get(name).value;
  if(get('useAccent').checked)next.accent=get('accentCode').value.trim().toLowerCase() || '#';
  for(const [key,[,label]] of Object.entries(designFields)){
   const copy=get('word-'+key).value.trim();
   if(copy && copy!==label)next.text[key]=copy;
  }
  return next;
 }
 function paint(){
  const draft=readDraft(),summary=get('previewPage').value==='summary';
  get('mockOrder').hidden=summary;get('mockSummary').hidden=!summary;
  preview.dataset.screen=summary?'home':'orders';
  preview.dataset.typeface=draft.typeface;
  preview.dataset.corners=draft.corners;
  get('brandIcon').innerHTML=symbol(draft.mark);
  const colors=accentColors(get('useAccent').checked?get('customAccent').value:swatches[draft.palette]);
  for(const node of [preview,form.querySelector('.swatches')]){
   for(const [key,value] of Object.entries(colors))node.style.setProperty('--tone-'+key,value);
  }
  for(const output of preview.querySelectorAll('[data-sample]')){
   const key=output.dataset.sample;
   output.textContent=draft.text[key] || designFields[key]?.[1] || samples[key];
   if(output.hasAttribute('role'))output.setAttribute('aria-label','Editar texto “'+output.textContent+'”');
  }
  get('colourControls').hidden=!get('useAccent').checked;
  get('palette').disabled=loading || writing || get('useAccent').checked;
  const canonical=value=>JSON.stringify({...value,text:Object.entries(value.text).sort()});
  dirty=!!published && canonical(draft)!==canonical(published);
  for(const control of [get('discardTheme'),get('publishTheme')])control.disabled=loading || writing || !dirty;
  get('themeVersion').textContent=loading?'A carregar o tema…':(published?.revision?'Tema '+published.revision:'Tema original')+
   (dirty?' · Alterações por publicar':' · Em uso');
 }
 function fill(design){
  for(const name of Object.keys(designOptions))get(name).value=design[name];
  for(const key of Object.keys(designFields))get('word-'+key).value=design.text[key] || '';
  get('useAccent').checked=!!design.accent;
  get('accentCode').value=get('customAccent').value=design.accent || swatches[design.palette];
  paint();
 }
 function lock(){
  for(const field of form.elements)field.disabled=loading || writing;
  get('discardTheme').disabled=writing || loading || !dirty;
  form.setAttribute('aria-busy',String(writing || loading));
  if(!loading)paint();
 }
 get('previewPage').onchange=paint;
 form.oninput=event=>{
  if(event.target===get('wordGroup'))groupChanged();
  if(event.target===get('palette'))get('accentCode').value=get('customAccent').value=swatches[event.target.value];
  if(event.target===get('customAccent'))get('accentCode').value=event.target.value;
  if(event.target===get('accentCode') && /^#[\da-f]{6}$/i.test(event.target.value))get('customAccent').value=event.target.value;
  feedback.textContent='';
  paint();
 };
 get('defaultTheme').onclick=()=>{
  fill(defaultDesign);feedback.textContent=dirty?'Tema original em pré-visualização. Publica para o aplicar.':'Este é o tema original.';
 };
 get('discardTheme').onclick=()=>{
  fill(published);feedback.textContent='Rascunho descartado.';
 };
 function retry(message){
  const refresh=document.createElement('button');
  refresh.type='button';refresh.textContent='Recarregar tema';
  refresh.onclick=()=>{dirty=false;void open();};
  feedback.textContent=message+' ';feedback.append(refresh);
 }
 async function open(restore){
  section.querySelector('.theme-head').after(feedback);
  if(writing)return;
  if(dirty && !restore){feedback.textContent='Retomaste as alterações por publicar.';return;}
  const id=++read;
  loading=true;lock();get('themeVersion').textContent='A carregar o tema…';
  feedback.textContent='A carregar o tema…';
  try{
   const result=await request('/account/appearance');
   if(id!==read || !active())return;
   published=checkedDesign(result);
   fill(restore?checkedDesign(restore):published);
   feedback.textContent=restore?'Versão anterior em pré-visualização. Publica para a aplicar.':'';
   loading=false;lock();
  }catch(e){if(id===read && active()){get('themeVersion').textContent='Tema indisponível';retry(e.message);}}
 }
 // A tecla Enter num texto não deve publicar um rascunho em todas as lojas.
 form.addEventListener('keydown',event=>{
  if(event.key==='Enter' && event.target.matches('input[type=text],input:not([type])'))event.preventDefault();
 });
 form.onsubmit=async event=>{
  event.preventDefault();
  if(loading || writing || !dirty || !active())return;
  const id=session;
  try{
   const draft=checkedDesign(readDraft());
   writing=true;lock();
   feedback.textContent='A publicar o tema…';
   const result=await request('/admin/appearance',{method:'POST',body:JSON.stringify(draft)});
   if(session!==id)return;
   published=checkedDesign(result);
   fill(published);
   if(active())feedback.textContent='Tema publicado. Volta a entrar na loja para ver as alterações.';
  }catch(error){
   if(id===session && active()){
    if(error.status===409)retry(error.message+' Ao recarregar, perdes o rascunho.');
    else feedback.textContent=error.message;
   }
  }finally{if(session===id){writing=false;lock();}}
 };
 function reset(){
  session++;read++;published=null;
  dirty=loading=writing=false;
  form.reset();groupChanged();switchPart('style');fill(defaultDesign);
  get('previewPage').value='summary';
  preview.classList.remove('night','narrow');
  for(const id of ['previewMobile','previewDark'])get(id).setAttribute('aria-pressed','false');
  lock();
 }
 reset();
 return {open,reset,hasDraft:()=>dirty};
}
