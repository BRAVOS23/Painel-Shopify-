const $=id=>document.getElementById(id);

export function initGuidance(request){
 const identity=document.querySelector('.account-identity');
 const code=document.createElement('small');
 code.id='businessCode';
 identity.append(code);
 const pane=$('accountPaneConta');
 pane.prepend(identity);
 const business=document.createElement('form');
 business.className='business-card';
 business.innerHTML=`<label>Nome do negócio<input id="businessName" required maxlength="80" autocomplete="organization"></label>
 <p class="muted">Meticais (MT) · Hora de Maputo</p>
 <button class="btn-ghost">Guardar nome</button><p role="status"></p>`;
 identity.after(business,$('deliverySettings'));
 const name=$('businessName'),save=business.querySelector('button'),message=business.querySelector('[role=status]');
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
 <li><button class="btn-ghost" data-step="setup">Configurar o negócio</button> Indica o nome da loja e define quanto pagas ao entregador por pedido concluído.</li>
 <li><button class="btn-ghost" data-step="connect">Ligar Shopify e Meta Ads</button> É opcional. Na Shopify, sincroniza os pedidos. No Meta Ads, escolhe a conta e confirma o câmbio para incluir os gastos.</li>
 <li><button class="btn-ghost" data-step="order">Criar pedido</button> Se já importaste o pedido, confirma-o em Pedidos para evitar duplicados.</li>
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
 const areas=[
  ['Resumo','Resumo do mês','Confere o que tens por entregar e o valor recebido. Escolhe outro mês para consultar pedidos anteriores.','Ver entregas de hoje',()=>$('tabBtnVendas').click()],
  ['Vendas','Pedidos e entregas','Organiza as entregas da semana. Se faltar um pedido, consulta a Lista e revê o período. Para mudar várias datas, selecciona os pedidos em Entregas.','Novo pedido',order],
  ['Produtos','Produtos e stock','Regista o custo por unidade e as quantidades em cada armazém. Sem custo, o lucro pode parecer maior.','Novo produto',()=>window.cloudBackend.canWrite()?window.openProductEditor(false):window.openAccountMenu()],
  ['Metricas','Resultados do negócio','Escolhe o período e compara o valor das entregas concluídas com os custos. Se ainda não há receitas, confirma os pedidos entregues.','Registar gastos',()=>$('subnavMetGastos').click()]
 ];
 for(const [id,title,info,label,action] of areas){
  const help=document.createElement('details');
  help.className='area-guide';
  help.innerHTML=`<summary>Ajuda · ${title}</summary><p>${info}</p><button class="btn-ghost">${label}</button>`;
  help.querySelector('button').onclick=action;
  if(id==='Resumo')guide.after(help);
  else $('sec'+id).prepend(help);
 }
 return account=>{
  if(owner!==account.uid){editing=false;owner=account.uid;message.textContent='';}
  if(!editing)name.value=account.businessName;
  name.disabled=save.disabled=!account.access.canWrite;
  code.textContent='Código para apoio técnico · '+account.uid;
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
