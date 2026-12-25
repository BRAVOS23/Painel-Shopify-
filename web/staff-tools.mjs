const $=id=>document.getElementById(id);
const labels={pilot:'Piloto',active:'Activo',trial:'Em teste',expired:'Expirado',pending:'Por activar',suspended:'Suspenso'};
const date=value=>new Date(value).toLocaleDateString('pt-MZ',{timeZone:'Africa/Maputo'});
const isoDay=value=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Maputo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));

export function initStaffTools({request,reload,workspace=null}){
 const embedded=!workspace;
 const panel=workspace || document.createElement('dialog');
 const launch=$('openPlatformAdmin');
 const support=document.createElement('button');
 support.className='btn-ghost';
 support.textContent='Diagnóstico técnico';
 support.hidden=true;
 launch.after(support);
 if(embedded){
  panel.id='platformAdminDialog';
  panel.className='app-dialog platform-admin';
  document.body.append(panel);
 }
 panel.innerHTML=`
  ${embedded?'<div class="dialog-head"><h2>Administração</h2><button class="dialog-close" aria-label="Fechar administração">×</button></div>':''}
  <div class="${embedded?'dialog-body':'staff-body'}">
   <p id="platformHealth" class="muted"></p>
   <div class="staff-stats">
    <div>Contas carregadas<strong id="staffTotal">—</strong></div>
    <div>Pedidos de acesso<strong id="staffRequests">—</strong></div>
    <div>Activas ou em teste<strong id="staffActive">—</strong></div>
   </div>
   <div class="staff-filters">
    <label>Procurar nas contas carregadas<input id="staffSearch" type="search" placeholder="Nome, email ou código"></label>
    <label>Mostrar<select id="staffFilter"><option value="">Todas as contas</option><option value="request">Com pedido de acesso</option><option value="activeOrTrial">Activas ou em teste</option><option value="due">Expiram em 7 dias</option><option value="expired">Acesso expirado</option><option value="suspended">Suspensas</option></select></label>
    <button class="btn-ghost" id="reloadBusinesses">Actualizar lista</button>
   </div>
   <p class="muted">Os registos indicam o volume de dados por negócio. As leituras facturadas são medidas separadamente no Firebase.</p>
   <div id="platformBusinesses"></div>
   <button class="btn-ghost" id="moreBusinesses" hidden>Mais negócios</button>
   <form id="subscriptionForm" hidden>
    <h3 id="grantTitle">Gerir acesso</h3>
    <label>Código do negócio<input id="subscriptionUid" readonly required></label>
    <label>Plano<select id="subscriptionPlan"></select></label>
    <label>Estado<select id="subscriptionStatus"><option value="active">Activo</option><option value="trial">Teste autorizado</option><option value="suspended">Suspenso</option></select></label>
    <label>Válido até (Maputo)<input id="subscriptionExpiry" type="date"></label>
    <label>Meio verificado fora do painel<select id="subscriptionMethod">
     <option value="manual">Manual / sem cobrança</option><option value="paypal">PayPal · confirmação manual</option>
     <option value="mpesa">M-Pesa</option><option value="emola">e-Mola</option><option value="bank">Transferência</option>
    </select></label>
    <label>Referência da transacção<input id="subscriptionReference" maxlength="120"></label>
    <div id="grantOffer" hidden>
     <label>Cupão de desconto<select id="grantCoupon"><option value="">Sem cupão</option></select></label>
     <label hidden>Preço antes do desconto (MT)<input id="grantGross" type="number" min="0.01" max="1000000" step=".01"></label>
     <p id="grantQuote" role="status"></p>
    </div>
    <label>Valor recebido ou equivalente em MT<input id="subscriptionAmount" type="number" min="0" step="0.01"></label>
    <p class="muted">Confirma o recebimento na conta do vendedor antes de activar um acesso pago. Este formulário não cobra o cliente.</p>
    <label id="paypalCheck" hidden><input type="checkbox" id="confirmedPaypal"> Confirmei que o pagamento foi concluído na minha conta PayPal e conferi o valor e o cliente.</label>
    <div class="cloud-actions"><button class="btn-primary" type="submit">Guardar acesso</button>
    <button type="button" class="btn-ghost" id="cancelGrant">Cancelar</button></div>
   </form>
   <p id="platformAdminMessage" role="status"></p>
   <details><summary>Registo das alterações administrativas</summary>
    <button class="btn-ghost" id="loadPlatformAudit">Consultar registo</button>
    <div id="platformAudit"></div>
    <button class="btn-ghost" id="moreEvents" hidden>Mais registos</button>
   </details>
  </div>`;
 if(embedded)panel.querySelector('.dialog-close').onclick=()=>panel.close();
 let account=null,rows=[],after=null,auditAfter=null,session=0,listRequest=0;
 const form=$('subscriptionForm'),message=$('platformAdminMessage');
 const counter=document.createElement('p');
 if(!embedded){
  const stats=panel.querySelector('.staff-stats');
  stats.insertAdjacentHTML('beforeend','<div>Expiram em 7 dias<strong id="staffDue">—</strong></div>');
  for(const [index,action] of ['','request','activeOrTrial','due'].entries()){
   const block=stats.children[index],filter=document.createElement('button');
   filter.type='button';filter.dataset.filter=action;
   filter.append(...block.childNodes);block.replaceWith(filter);
   filter.onclick=()=>{$('staffSearch').value='';$('staffFilter').value=action;draw();};
  }
  counter.className='staff-count';counter.setAttribute('role','status');
  $('platformBusinesses').before(counter);
 }
 const technical=document.createElement('dialog');
 technical.className='app-dialog';
 technical.innerHTML=`<div class="dialog-head"><h2>Diagnóstico técnico</h2><button class="dialog-close" aria-label="Fechar">×</button></div>
 <form id="supportForm" class="dialog-body"><label>UID do cliente indicado no Perfil<input required pattern="[a-zA-Z0-9_\\-]{1,128}" maxlength="128" autocomplete="off"></label>
 <button class="btn-primary">Consultar integrações</button><p id="diagnosis" role="status"></p></form>`;
 document.body.append(technical);
 technical.querySelector('button').onclick=()=>technical.close();
 support.onclick=()=>technical.showModal();
 technical.onclose=()=>{$('supportForm').reset();$('diagnosis').textContent='';};
 async function diagnose(uid){
  const health=await request('/admin/businesses/'+encodeURIComponent(uid)+'/health');
  return 'Acesso da loja · '+(labels[health.access] || 'Consultar estado')+' \n'+['shopify','meta'].map(key=>{
   const item=health[key];
   const state=!item.connected?'sem ligação':item.failed?'falha na sincronização':item.pending?'importação em curso':'ligada';
   const last=item.lastSync?new Date(item.lastSync).toLocaleString('pt-MZ',{timeZone:'Africa/Maputo'}):'sem sincronização registada';
   return (key==='shopify'?'Shopify':'Meta Ads')+' · '+state+' · '+last+'\n'+(!item.connected?'Confirma a autorização em Perfil → Integrações.':item.failed?'Confirma as permissões e pede à loja para voltar a sincronizar.':item.pending?'Aguarda o fim da importação antes de repetir.':'Ligação disponível.');
  }).join('\n');
 }
 $('supportForm').onsubmit=async event=>{
  event.preventDefault();
  const input=technical.querySelector('input'),uid=input.value.trim(),current=session;
  $('diagnosis').textContent='A consultar…';
  let result;
  try{result=await diagnose(uid);}catch(error){result=error.message;}
  if(technical.open && current===session && input.value.trim()===uid)$('diagnosis').textContent=result;
 };
 technical.querySelector('input').oninput=()=>{$('diagnosis').textContent='';};

 let offers=[],offerRequest=0;
 const coupon=$('grantCoupon'),gross=$('grantGross'),quote=$('grantQuote'),amount=$('subscriptionAmount');
 function updateQuote(){
  const offer=offers.find(item=>item.code===coupon.value);
  gross.parentElement.hidden=!offer;
  gross.required=!!offer;
  quote.textContent='';
  if(offer){
   const expected=Math.round(Math.round(Number(gross.value)*100)*(100-offer.percent)/100)/100;
   if(expected>0)quote.textContent='Confirma o recebimento de '+expected.toFixed(2).replace('.',',')+' MT. O cupão só é usado quando guardas o acesso.';
   amount.setCustomValidity(expected>0 && Number(amount.value)===expected?'':'Confirma o valor com o desconto aplicado.');
  }else amount.setCustomValidity('');
 }
 async function getOffers(){
  const current=++offerRequest;
  offers=[];coupon.replaceChildren(new Option('Sem cupão',''));updateQuote();
  try{
   let after=null;
   do{
    const response=await request('/admin/promotions'+(after?'?after='+encodeURIComponent(after):''));
    if(current!==offerRequest)return;
    offers.push(...response.offers.filter(item=>item.enabled && item.used<item.limit && Date.parse(item.expiresAt)>Date.now()));
    after=response.after;
   }while(after && offers.length<1000);
   for(const item of offers)coupon.add(new Option(item.code+' · '+item.percent+'%',item.code));
  }catch{if(current===offerRequest)quote.textContent='Não foi possível carregar os cupões.';}
 }
 coupon.onchange=gross.oninput=amount.oninput=updateQuote;
 function updateMethod(){
  const paypal=$('subscriptionMethod').value==='paypal';
  const allow=$('subscriptionStatus').value==='active' && $('subscriptionMethod').value!=='manual';
  $('grantOffer').hidden=!allow;
  if(!allow)coupon.value='';
  updateQuote();
  $('paypalCheck').hidden=!paypal;
  $('confirmedPaypal').checked=false;
  $('confirmedPaypal').required=$('subscriptionReference').required=paypal;
  amount.required=allow;
  amount.min=allow?'0.01':'0';
  $('subscriptionMethod').disabled=$('subscriptionStatus').value!=='active';
  for(const input of [amount,$('subscriptionReference')]){
   input.parentElement.hidden=!allow;
   if(!allow)input.value='';
  }
  $('subscriptionExpiry').required=$('subscriptionStatus').value!=='suspended';
  $('subscriptionReference').placeholder=paypal?'ID PayPal de 17 ou 19 caracteres':'Opcional';
 }
 function edit(row){
  form.reset();void getOffers();
  form.hidden=false;
  form.dataset.revision=String(row.access.revision);
  $('grantTitle').textContent='Gerir acesso · '+(row.businessName || row.email || row.uid);
  $('subscriptionUid').value=row.uid;
  $('subscriptionPlan').replaceChildren(...account.plans.map(plan=>new Option(plan.name,plan.id)));
  $('subscriptionPlan').value=row.access.planId;
  $('subscriptionStatus').value=row.access.status==='trial'?'trial':'active';
  $('subscriptionExpiry').value=Date.parse(row.access.expiresAt)>Date.now()?isoDay(row.access.expiresAt):'';
  updateMethod();message.textContent='';
  form.scrollIntoView({block:'start'});
 }
 function draw(){
  const pending=row=>row.activationRequestStatus==='pending';
  const available=row=>!row.accountStatus && !row.paused && ['active','trial'].includes(row.access.status);
  const due=row=>available(row) && Date.parse(row.access.expiresAt)>Date.now() &&
   Date.parse(row.access.expiresAt)<=Date.now()+7*86400000;
  const matches={request:pending,activeOrTrial:available,due,suspended:row=>row.paused || row.access.status==='suspended'};
  const rank=row=>pending(row)?0:due(row)?1:2;
  const search=$('staffSearch').value.trim().toLowerCase(),filter=$('staffFilter').value;
  panel.dispatchEvent(new CustomEvent('business-list',{detail:{rows,after}}));
  $('staffTotal').textContent=rows.length;
  $('staffRequests').textContent=rows.filter(pending).length;
  $('staffActive').textContent=rows.filter(available).length;
  if(!embedded){
   $('staffDue').textContent=rows.filter(due).length;
   for(const field of panel.querySelectorAll('[data-filter]'))field.setAttribute('aria-pressed',String(filter===field.dataset.filter));
  }
  const list=$('platformBusinesses');
  list.replaceChildren();
  for(const row of [...rows].sort((a,b)=>rank(a)-rank(b))){
   if(filter && !(Object.hasOwn(matches,filter)?matches[filter](row):row.access.status===filter))continue;
   if(search && ![row.email,row.businessName,row.uid].some(value=>value?.toLowerCase().includes(search)))continue;
   const item=document.createElement('article');
   item.className='admin-business';
   item.innerHTML=`<div><strong></strong><small></small></div><div class="access-state"><b></b><small></small></div>
    <div class="cloud-actions"><button class="btn-ghost">Gerir acesso</button><button class="btn-ghost">Ver integrações</button></div><p class="muted" role="status"></p>`;
   item.querySelector('strong').textContent=row.businessName || row.email || row.uid;
   if(!embedded){
    const monogram=document.createElement('i');
    monogram.className='shop-initial';monogram.setAttribute('aria-hidden','true');
    monogram.textContent=(row.businessName || row.email || row.uid).trim().slice(0,1).toUpperCase();
    item.firstElementChild.prepend(monogram);
   }
   const [contact,plan]=item.querySelectorAll('small');
   contact.textContent=row.businessName && row.email?row.email:row.uid;
   const badge=item.querySelector('b');
   badge.textContent=row.accountStatus?'Em encerramento':row.paused?'Suspenso':pending(row)?'Pedido de acesso':labels[row.access.status];
   badge.dataset.state=row.paused?'suspended':pending(row)?'pending':row.access.status;
   plan.textContent=(account.plans.find(p=>p.id===row.access.planId)?.name || 'Sem plano')+(row.access.expiresAt?' · '+date(row.access.expiresAt):'');
   if(due(row)){plan.dataset.due='true';plan.textContent+=' · Renovar em breve';}
   const usage=document.createElement('small');
   const counts=row.usage?.counts;
   const groups=['fluxo','vendas','produtos','ads','operacional'];
   if(counts && groups.every(key=>Number.isSafeInteger(counts[key]) && counts[key]>=0)){
    const total=groups.reduce((sum,key)=>sum+counts[key],0);
    usage.textContent='Registos · '+total.toLocaleString('pt-MZ')+' / 10 000';
    if(total>=8000){
     usage.dataset.warning='true';
     usage.textContent+=total>=10000?' · Rever capacidade':' · Perto do limite';
    }
   }else usage.textContent='Contagem indisponível';
   contact.after(usage);
   const [grant,health]=item.querySelectorAll('button');
   grant.dataset.grant=health.dataset.health=row.uid;
   grant.disabled=Boolean(row.accountStatus);
   grant.onclick=()=>edit(row);
   health.onclick=async()=>{
    const note=item.querySelector('p');
    if(note.textContent){note.textContent='';health.textContent='Ver integrações';return;}
    health.disabled=true;health.textContent='A consultar…';
    try{note.textContent=await diagnose(row.uid);}catch(error){note.textContent=error.message;}
    finally{health.disabled=false;health.textContent='Fechar diagnóstico';}
   };
   if(!embedded && !row.protected && !row.accountStatus){
    const action=document.createElement('button');
    action.type='button';action.className='toggle-pause';action.textContent=row.paused?'Reabrir':'Suspender';
    action.onclick=()=>row.requiresNewPlan?edit(row):panel.dispatchEvent(new CustomEvent('change-access',{detail:row}));
    grant.parentElement.append(action);
   }
   list.append(item);
  }
  const quantity=list.children.length;
  counter.textContent=(quantity===1?'1 negócio':quantity+' negócios')+(after?' nesta página e nas anteriores. Carrega mais para completar a pesquisa.':'')+(filter || search?' · Lista filtrada':'');
  if(!list.children.length)list.textContent=filter==='request'?'Sem pedidos de acesso nesta lista.':filter==='due'?'Nenhum acesso desta lista expira nos próximos 7 dias.':'Nenhuma conta encontrada nesta lista.';
 }
 async function businesses(reset=true){
  const current=++listRequest;
  $('moreBusinesses').disabled=true;
  try{
   const result=await request('/admin/businesses'+(!reset && after?'?after='+encodeURIComponent(after):''));
   if(current!==listRequest)return;
   rows=reset?result.businesses:rows.concat(result.businesses);
   after=result.after;
   $('moreBusinesses').hidden=!after;
   draw();
  }catch(error){if(current===listRequest)message.textContent=error.message;}
  finally{if(current===listRequest)$('moreBusinesses').disabled=false;}
 }
 async function show(){
  if(!account?.admin)return;
  if(embedded)panel.showModal();
  else panel.hidden=false;
  message.textContent='';
  const current=session;
  try{
   const health=await request('/admin/health');
   if(current!==session)return;
   panel.dispatchEvent(new CustomEvent('platform-health',{detail:health}));
   $('platformHealth').textContent=(health.mode==='pilot'?'Modo piloto':'Modo comercial')+' · Cobrança manual · Documentos legais '+(health.legalApproved?'publicados':'por validar');
   await businesses();
  }catch(error){if(current===session)message.textContent=error.message;}
 }
 launch.onclick=show;
 $('staffSearch').oninput=draw;
 $('staffFilter').onchange=draw;
 $('reloadBusinesses').onclick=()=>businesses();
 $('moreBusinesses').onclick=()=>businesses(false);
 $('cancelGrant').onclick=()=>{form.hidden=true;form.reset();message.textContent='';};
 $('subscriptionMethod').onchange=updateMethod;
 $('subscriptionStatus').onchange=()=>{
  if($('subscriptionStatus').value!=='active'){
   $('subscriptionMethod').value='manual';amount.value=$('subscriptionReference').value='';
   if($('subscriptionStatus').value==='suspended')$('subscriptionExpiry').value='';
  }
  updateMethod();
 };
 form.onsubmit=async event=>{
  event.preventDefault();
  if(!form.reportValidity() || !account?.admin)return;
  const current=session,button=form.querySelector('[type="submit"]');
  const uid=$('subscriptionUid').value;
  const body={requestId:crypto.randomUUID(),revision:Number(form.dataset.revision),planId:$('subscriptionPlan').value,
   status:$('subscriptionStatus').value,expiresOn:$('subscriptionExpiry').value,method:$('subscriptionMethod').value,
   ...(coupon.value?{coupon:coupon.value,grossAmount:Number(gross.value)}:{}),
   reference:$('subscriptionReference').value.trim(),...($('subscriptionAmount').value?{amount:Number($('subscriptionAmount').value)}:{})};
  button.disabled=true;
  try{
   await request('/admin/businesses/'+encodeURIComponent(uid)+'/subscription',{method:'POST',body:JSON.stringify(body)});
   if(current!==session)return;
   form.hidden=true;form.reset();
   message.textContent='Acesso atualizado e alteração registada.';
   await businesses();
   if(current===session && reload)await reload();
  }catch(error){if(current===session)message.textContent=error.message;}
  finally{button.disabled=false;}
 };
 async function audit(more=false){
  const current=session;
  try{
   const result=await request('/admin/audit'+(more && auditAfter?'?after='+encodeURIComponent(auditAfter):''));
   if(current!==session)return;
   const log=$('platformAudit');
   if(!more)log.replaceChildren();
   auditAfter=result.after;$('moreEvents').hidden=!auditAfter;
   for(const event of result.events){
    const p=document.createElement('p');
    const action=({'integrations.checked':'Consulta de integrações','subscription.changed':'Alteração de acesso','access.paused':'Loja suspensa','access.resumed':'Loja reaberta','promotion.created':'Criação de cupão','promotion.changed':'Alteração de cupão','appearance.changed':'Alteração do tema'})[event.action] || event.action;
    const dateText=new Date(event.at).toLocaleString('pt-MZ',{timeZone:'Africa/Maputo'});
    const context=rows.find(row=>row.uid===event.targetUid);
    const info=[event.reason,event.next?.code,event.next?.coupon,labels[event.next?.status],event.next?.method==='paypal'?'PayPal confirmado manualmente · '+event.next.amount+' MT · '+event.next.reference:''].filter(Boolean);
    const heading=document.createElement('strong');
    heading.textContent=[action,context?.businessName,dateText].filter(Boolean).join(' · ');
    const source=document.createElement('small');
    source.textContent=['Equipa '+event.actorId,event.targetUid?'Negócio '+event.targetUid:''].filter(Boolean).join(' · ');
    p.append(heading,document.createElement('br'));
    if(event.action==='appearance.changed' && event.next){
     info.push('Tema '+event.next.revision+' · '+(Object.keys(event.next.text || {}).length)+' textos personalizados');
     if(!embedded && event.previous){
      const restore=document.createElement('button');
      restore.type='button';restore.textContent='Ver versão anterior';
      restore.onclick=()=>panel.dispatchEvent(new CustomEvent('recover-theme',{detail:event.previous}));
      p.append(restore);
     }
    }
    if(info.length)p.append(info.join(' · '),document.createElement('br'));
    p.append(source);
    log.append(p);
   }
   if(!log.children.length)log.textContent='Sem registos.';
  }catch(error){if(current===session)message.textContent=error.message;}
 }
 $('loadPlatformAudit').onclick=()=>audit();
 $('moreEvents').onclick=()=>audit(true);
 function reset(){
  session++;listRequest++;offerRequest++;offers=[];coupon.replaceChildren(new Option('Sem cupão',''));updateQuote();account=null;rows=[];after=auditAfter=null;
  technical.close();support.hidden=launch.hidden=true;
  if(embedded)panel.close();else panel.hidden=true;
  $('staffSearch').value=$('staffFilter').value='';
  $('platformBusinesses').replaceChildren();$('platformAudit').replaceChildren();
  if(!embedded){counter.textContent='';$('staffDue').textContent='';}
  form.hidden=true;form.reset();$('grantTitle').textContent='Gerir acesso';
  for(const id of ['staffTotal','staffActive','staffRequests','platformHealth','platformAdminMessage','diagnosis'])$(id).textContent='';
  $('moreBusinesses').hidden=$('moreEvents').hidden=true;
  panel.querySelector('details').open=false;
 }
 return {reset,show,refresh:businesses,apply(value){
  if(account && (account.uid!==value.uid || account.admin!==value.admin || account.canDiagnose!==value.canDiagnose))reset();
  account=value;
  launch.hidden=!embedded || !account.admin;
  support.hidden=!account.canDiagnose;
 }};
}
