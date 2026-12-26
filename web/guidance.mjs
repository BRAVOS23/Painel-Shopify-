import {infoButton} from './info.mjs';
const $=id=>document.getElementById(id);

export function enableUidCopy(code,button,message){
 button.onclick=async()=>{
  const uid=code.textContent;
  if(!uid)return;
  try{
   await navigator.clipboard.writeText(uid);
   if(code.textContent===uid)message.textContent='UID copiado.';
  }catch{
   if(code.textContent!==uid)return;
   window.getSelection()?.selectAllChildren(code);
   message.textContent='Selecciona e copia o UID manualmente.';
  }
 };
 return uid=>{
  if(code.textContent!==uid)message.textContent='';
  code.textContent=uid;
 };
}

export function initGuidance(request){
 const identity=document.querySelector('.account-identity');
 identity.insertAdjacentHTML('beforeend',`
  <div id="accountCode" class="business-card">
   <div class="mini-heading"><strong>O teu UID</strong></div>
   <code id="businessCode"></code>
   <div class="cloud-actions">
    <button type="button" id="copyBusinessUid" class="btn-ghost">Copiar UID</button>
    <small id="businessUidStatus" role="status"></small>
   </div>
  </div>`);
 $('accountCode').querySelector('.mini-heading').append(infoButton('Código de utilizador (UID)','Identifica a tua conta quando pedes apoio. As permissões da equipa são independentes do plano da loja. Nunca partilhes a palavra-passe nem códigos recebidos por email.'));
 const showUid=enableUidCopy($('businessCode'),$('copyBusinessUid'),$('businessUidStatus'));
 const pane=$('accountPaneConta');
 pane.prepend(identity);
 const business=document.createElement('form');
 business.className='business-card';
 business.innerHTML=`<div class="mini-heading"><label for="businessName">Nome do negócio</label></div>
 <input id="businessName" placeholder="Nome da loja" required maxlength="80" autocomplete="organization">
 <button type="submit" class="btn-ghost" aria-label="Guardar nome">Guardar</button><p role="status"></p>`;
 business.querySelector('.mini-heading').append(infoButton('Nome do negócio','Este nome aparece no topo do painel. Os valores são apresentados em meticais (MT) e os horários seguem a hora de Maputo.'));
 identity.after(business,$('deliverySettings'));
 const name=$('businessName'),save=business.querySelector('[type=submit]'),message=business.querySelector('[role=status]');
 let owner,editing=false;
 name.oninput=()=>{editing=true;message.textContent='';};
 business.onsubmit=async event=>{
  event.preventDefault();
  const current=owner;
  name.disabled=save.disabled=true;
  try{
   const result=await request('/account/business',{method:'POST',body:JSON.stringify({name:name.value})});
   if(current!==owner)return;
   name.value=result.businessName;
   window.dispatchEvent(new CustomEvent('business-renamed',{detail:result.businessName}));
   editing=false;
   message.textContent='Nome guardado.';
  }catch(error){if(current===owner)message.textContent=error.message;}
  finally{if(current===owner)name.disabled=save.disabled=!window.cloudBackend.canWrite();}
 };
 const guide=document.createElement('details');
 guide.className='area-guide';
 guide.id='firstSteps';
 guide.innerHTML=`<summary>Primeiros passos</summary>
 <ol>
 <li><button class="btn-ghost" data-step="setup">Configurar o negócio</button> Dá um nome à loja e indica quanto pagas por entrega.</li>
 <li><button class="btn-ghost" data-step="connect">Ligar Shopify e Meta Ads</button> Opcional. Importa pedidos da Shopify e gastos do Meta Ads.</li>
 <li><button class="btn-ghost" data-step="order">Criar pedido</button> Regista a primeira entrega ou consulta a lista de pedidos importados.</li>
 </ol><button class="btn-ghost" data-step="close">Já percebi</button>`;
 $('secResumo').prepend(guide);
 const settings=()=>{
  window.openAccountMenu();
  business.scrollIntoView({block:'start'});
 };
 const connections=()=>window.openAccountMenu('Integracoes');
 const order=()=>window.cloudBackend.canWrite()?$('summaryNewOrder').click():window.openAccountMenu();
 let key;
 guide.querySelector('[data-step=setup]').onclick=settings;
 guide.querySelector('[data-step=connect]').onclick=connections;
 guide.querySelector('[data-step=order]').onclick=order;
 guide.querySelector('[data-step=close]').onclick=()=>{guide.open=false;};
 guide.ontoggle=()=>{if(key)try{localStorage.setItem(key,guide.open?'open':'closed');}catch{}};
 for(const id of ['Resumo','Vendas','Produtos','Metricas']){
  const help=document.createElement('details');
  help.id='helpFor'+id;
  help.className='area-guide context-guide';
  if(id==='Resumo')guide.after(help);
  else $('sec'+id).prepend(help);
 }
 return account=>{
  if(owner!==account.uid){editing=false;owner=account.uid;message.textContent='';}
  if(!editing)name.value=account.businessName;
  name.disabled=save.disabled=!account.access.canWrite;
  showUid(account.uid);
  const next=window.cloudBackend.preferenceKey('firstSteps');
  if(key!==next){
   key=next;
   let preference;
   try{preference=localStorage.getItem(key);}catch{}
   guide.open=preference?preference==='open':!window.cloudBackend.read('vendas').length;
   for(const help of document.querySelectorAll('.area-guide:not(#firstSteps)'))help.open=false;
  }
  guide.querySelector('[data-step=order]').textContent=account.access.canWrite?'Criar pedido':'Consultar acesso';
 };
}
