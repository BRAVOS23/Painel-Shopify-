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
    <label>Mostrar<select id="staffFilter"><option value="">Todas as contas</option><option value="request">Com pedido de acesso</option><option value="expired">Acesso expirado</option><option value="suspended">Suspensas</option></select></label>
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
 const technical=document.createElement('dialog');
 technical.className='app-dialog';
 technical.innerHTML=`<div class="dialog-head"><h2>Diagnóstico técnico</h2><button class="dialog-close" aria-label="Fechar">×</button></div>
 <form id="supportForm" class="dialog-body"><label>Código do negócio indicado no Perfil<input required pattern="[a-zA-Z0-9_\\-]{1,128}" maxlength="128" autocomplete="off"></label>
 <button class="btn-primary">Consultar integrações</button><p id="diagnosis" role="status"></p></form>`;
 document.body.append(technical);
 technical.querySelector('button').onclick=()=>technical.close();
 support.onclick=()=>technical.showModal();
 technical.onclose=()=>{$('supportForm').reset();$('diagnosis').textContent='';};
 async function diagnose(uid){
  const health=await request('/admin/businesses/'+encodeURIComponent(uid)+'/health');
  return ['shopify','meta'].map(key=>{
   const item=health[key];
   const state=!item.connected?'sem ligação':item.failed?'falha na sincronização':item.pending?'importação em curso':'ligada';
   const last=item.lastSync?new Date(item.lastSync).toLocaleString('pt-MZ',{timeZone:'Africa/Maputo'}):'sem sincronização registada';
   return (key==='shopify'?'Shopify':'Meta Ads')+' · '+state+' · '+last;
  }).join(' | ');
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

 function updateMethod(){
  const paypal=$('subscriptionMethod').value==='paypal';
  $('paypalCheck').hidden=!paypal;
  $('confirmedPaypal').checked=false;
  $('confirmedPaypal').required=$('subscriptionReference').required=$('subscriptionAmount').required=paypal;
  $('subscriptionAmount').min=paypal?'0.01':'0';
  $('subscriptionReference').placeholder=paypal?'ID PayPal de 17 ou 19 caracteres':'Opcional';
 }
 function edit(row){
  form.reset();updateMethod();
  form.hidden=false;
  form.dataset.revision=String(row.access.revision);
  $('grantTitle').textContent='Gerir acesso · '+(row.businessName || row.email || row.uid);
  $('subscriptionUid').value=row.uid;
  $('subscriptionPlan').replaceChildren(...account.plans.map(plan=>new Option(plan.name,plan.id)));
  $('subscriptionPlan').value=row.access.planId;
  $('subscriptionStatus').value=['active','trial','suspended'].includes(row.access.status)?row.access.status:'active';
  $('subscriptionExpiry').value=row.access.expiresAt?isoDay(row.access.expiresAt):'';
  message.textContent='';
  form.scrollIntoView({block:'start'});
 }
 function draw(){
  const pending=row=>row.activationRequestStatus==='pending';
  const search=$('staffSearch').value.trim().toLowerCase(),filter=$('staffFilter').value;
  $('staffTotal').textContent=rows.length;
  $('staffRequests').textContent=rows.filter(pending).length;
  $('staffActive').textContent=rows.filter(row=>['active','trial'].includes(row.access.status)).length;
  const list=$('platformBusinesses');
  list.replaceChildren();
  for(const row of rows){
   if(filter && !(filter==='request'?pending(row):row.access.status===filter))continue;
   if(search && ![row.email,row.businessName,row.uid].some(value=>value?.toLowerCase().includes(search)))continue;
   const item=document.createElement('article');
   item.className='admin-business';
   item.innerHTML=`<div><strong></strong><small></small></div><div class="access-state"><b></b><small></small></div>
    <div class="cloud-actions"><button class="btn-ghost">Gerir acesso</button><button class="btn-ghost">Ver integrações</button></div><p class="muted" role="status"></p>`;
   item.querySelector('strong').textContent=row.businessName || row.email || row.uid;
   const [contact,plan]=item.querySelectorAll('small');
   contact.textContent=row.businessName && row.email?row.email:row.uid;
   const badge=item.querySelector('b');
   badge.textContent=row.accountStatus?'Em encerramento':pending(row)?'Pedido de acesso':labels[row.access.status];
   badge.dataset.state=pending(row)?'pending':row.access.status;
   plan.textContent=(account.plans.find(p=>p.id===row.access.planId)?.name || 'Sem plano')+(row.access.expiresAt?' · '+date(row.access.expiresAt):'');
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
    health.disabled=true;
    try{note.textContent=await diagnose(row.uid);}catch(error){note.textContent=error.message;}
    finally{health.disabled=false;}
   };
   list.append(item);
  }
  if(!list.children.length)list.textContent='Nenhuma conta encontrada nesta lista.';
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
 form.onsubmit=async event=>{
  event.preventDefault();
  if(!form.reportValidity() || !account?.admin)return;
  const current=session,button=form.querySelector('[type="submit"]');
  const uid=$('subscriptionUid').value;
  const body={requestId:crypto.randomUUID(),revision:Number(form.dataset.revision),planId:$('subscriptionPlan').value,
   status:$('subscriptionStatus').value,expiresOn:$('subscriptionExpiry').value,method:$('subscriptionMethod').value,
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
    const action=event.action==='integrations.checked'?'Consulta de integrações':event.action==='subscription.changed'?'Alteração de acesso':event.action;
    p.textContent=[new Date(event.at).toLocaleString('pt-MZ',{timeZone:'Africa/Maputo'}),action,'Equipa '+event.actorId,'Negócio '+event.targetUid,labels[event.next?.status],event.next?.method==='paypal'?'PayPal confirmado manualmente · '+event.next.amount+' MT · '+event.next.reference:''].filter(Boolean).join(' · ');
    log.append(p);
   }
   if(!log.children.length)log.textContent='Sem registos.';
  }catch(error){if(current===session)message.textContent=error.message;}
 }
 $('loadPlatformAudit').onclick=()=>audit();
 $('moreEvents').onclick=()=>audit(true);
 function reset(){
  session++;listRequest++;account=null;rows=[];after=auditAfter=null;
  technical.close();support.hidden=launch.hidden=true;
  if(embedded)panel.close();else panel.hidden=true;
  $('staffSearch').value=$('staffFilter').value='';
  $('platformBusinesses').replaceChildren();$('platformAudit').replaceChildren();
  form.hidden=true;form.reset();$('grantTitle').textContent='Gerir acesso';
  for(const id of ['staffTotal','staffActive','staffRequests','platformHealth','platformAdminMessage','diagnosis'])$(id).textContent='';
  $('moreBusinesses').hidden=$('moreEvents').hidden=true;
  panel.querySelector('details').open=false;
 }
 return {reset,show,apply(value){
  if(account && (account.uid!==value.uid || account.admin!==value.admin || account.canDiagnose!==value.canDiagnose))reset();
  account=value;
  launch.hidden=!embedded || !account.admin;
  support.hidden=!account.canDiagnose;
 }};
}
