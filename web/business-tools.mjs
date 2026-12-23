import {initGuidance} from './guidance.mjs';
import {initDeliverySettings} from './delivery-settings.mjs';
import {initPrivacyTools} from './privacy-tools.mjs';
const $=id=>document.getElementById(id);
const money=value=>value===null?'Preço por definir':new Intl.NumberFormat('pt-MZ',{style:'currency',currency:'MZN'}).format(value);
const escape=value=>String(value ?? '').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export function initBusinessTools({request,refresh,exportSnapshot,authenticate,deleteLogin}){
 let account=null,adminAfter=null,adminRows=[];
 const deliverySettings=initDeliverySettings({request,refresh});
 const privacy=initPrivacyTools({request,exportSnapshot,authenticate,deleteLogin});
 const card=document.createElement('section');card.className='business-card';card.innerHTML='<h3>Plano e acesso</h3><p id="businessPlanDescription"></p><p class="muted" id="businessPlanExpiry"></p><div class="cloud-actions"><button class="btn-ghost" id="requestAccess">Pedir ativação ou renovação</button><button class="btn-ghost" id="openPlatformAdmin" hidden>Administração</button></div><p id="businessAccessMessage" role="status"></p>';$('accountPaneConta').prepend(card);
 const notice=document.createElement('div');notice.id='readOnlyNotice';notice.className='access-notice';notice.hidden=true;notice.setAttribute('role','status');notice.innerHTML='<span>O acesso está apenas para consulta. Podes consultar e exportar os teus dados.</span><button class="btn-ghost" id="openAccessMenu">Ver plano</button>';document.querySelector('.wrap header')?.after(notice);if(!notice.isConnected)document.querySelector('.wrap').prepend(notice);
 const dialog=document.createElement('dialog');dialog.id='platformAdminDialog';dialog.className='app-dialog platform-admin';dialog.innerHTML='<div class="dialog-head"><h2>Administração</h2><button type="button" class="dialog-close" aria-label="Fechar administração">×</button></div><div class="dialog-body"><p class="muted">Ativação manual. Os valores e referências são registos administrativos; esta área não efetua cobranças.</p><p id="platformHealth" class="muted"></p><button class="btn-ghost" id="reloadBusinesses">Atualizar lista</button><div id="platformBusinesses"></div><button class="btn-ghost" id="moreBusinesses" hidden>Mais negócios</button><form id="subscriptionForm" hidden><h3>Gerir acesso</h3><label>Negócio<input id="subscriptionUid" readonly required></label><label>Plano<select id="subscriptionPlan"></select></label><label>Estado<select id="subscriptionStatus"><option value="active">Ativo</option><option value="trial">Teste autorizado</option><option value="suspended">Suspenso</option></select></label><label>Válido até (Maputo)<input id="subscriptionExpiry" type="date"></label><label>Meio verificado fora do painel<select id="subscriptionMethod"><option value="manual">Manual / sem cobrança</option><option value="mpesa">M-Pesa</option><option value="emola">e-Mola</option><option value="bank">Transferência</option></select></label><label>Referência (opcional)<input id="subscriptionReference" maxlength="120"></label><label>Valor recebido em MT (opcional)<input id="subscriptionAmount" type="number" min="0" step="0.01"></label><p class="muted">Confirma o recebimento diretamente no meio de pagamento antes de registar uma ativação paga. Não existem preços automáticos configurados.</p><button class="btn-primary" type="submit">Guardar acesso</button></form><p id="platformAdminMessage" role="status"></p><details><summary>Registo das alterações administrativas</summary><button class="btn-ghost" id="loadPlatformAudit">Consultar registo</button><div id="platformAudit"></div></details></div>';
 document.body.append(dialog);dialog.querySelector('.dialog-close').onclick=()=>dialog.close();
 const guidance=initGuidance(request);
 const support=document.createElement('button');
 support.className='btn-ghost';
 support.textContent='Diagnóstico técnico';
 support.hidden=true;
 $('openPlatformAdmin').after(support);
 const technical=document.createElement('dialog');
 technical.className='app-dialog';
 technical.innerHTML=`<div class="dialog-head"><h2>Diagnóstico técnico</h2><button class="dialog-close" aria-label="Fechar">×</button></div>
 <form id="supportForm" class="dialog-body"><label>Código do negócio indicado no Perfil<input required maxlength="128" autocomplete="off"></label>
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
  const input=technical.querySelector('input'),uid=input.value.trim(),owner=account.uid;
  $('diagnosis').textContent='A consultar…';
  let message;
  try{message=await diagnose(uid);}catch(error){message=error.message;}
  if(technical.open && account?.uid===owner && input.value.trim()===uid)$('diagnosis').textContent=message;
 };
 technical.querySelector('input').oninput=()=>{$('diagnosis').textContent='';};
 function readonly(){
  const disabled=account?.access.canWrite===false;
  for(const formId of ['vendaForm','adForm','outroForm','opForm','produtoForm','scheduleForm','reconcileForm']){
   const form=$(formId);if(!form)continue;for(const input of form.querySelectorAll('input,select,textarea,button')){if(disabled && !input.disabled){input.disabled=true;input.dataset.accessDisabled='true';}else if(!disabled && input.dataset.accessDisabled){input.disabled=false;delete input.dataset.accessDisabled;}}
  }
  const selector='[onclick^="markStatus"],[onclick^="delete"],[onclick^="editVenda"],[onclick^="editProduto"],[onclick^="editAd"],[onclick^="editOutro"],[onclick^="editOp"],[onclick^="window.openReschedule"],[onclick^="mover"],#connectShopify,#connectMeta,#syncShopify,#syncMeta,#disconnectShopify,#disconnectMeta,#chooseMetaAccount,#verifyOrderCounts,#importReportHistory,#stopReportHistory,#summaryNewOrder,#summaryReschedule,#summaryCarryButton,#carryOrdersButton,#registerExpense,#linkShopifyProducts,#catalogLinkSave,#reconcileNames,#shopifyNativeImportBtn,#shopifyNativeFile,#cloudImport,[onclick^="importarBackup"],[onclick^="guardarMapeamentoShopify"]';
  for(const button of document.querySelectorAll(selector)){if(disabled && !button.disabled){button.disabled=true;button.dataset.accessDisabled='true';}else if(!disabled && button.dataset.accessDisabled){button.disabled=false;delete button.dataset.accessDisabled;}}
 }
 let pending=false;new MutationObserver(()=>{if(pending)return;pending=true;queueMicrotask(()=>{pending=false;readonly();});}).observe(document.body,{childList:true,subtree:true});
 function apply(value){account=value;guidance(value);support.hidden=!value.canDiagnose;deliverySettings.apply(value);privacy.apply(value);notice.querySelector('span').textContent=value.access.legalRequired?'Lê os termos e a privacidade publicados no menu de conta para continuar.':'O acesso está apenas para consulta. Podes consultar e exportar os teus dados.';notice.hidden=value.access.canWrite;$('openPlatformAdmin').hidden=!value.admin;
  const status={pilot:'Piloto',pending:'Aguarda ativação',active:'Ativo',trial:'Teste autorizado',expired:'Validade terminada',suspended:'Suspenso'}[value.access.status] || value.access.status;
  const plan=value.plans.find(plan=>plan.id===value.access.planId)?.name || value.access.planId;
  $('businessPlanDescription').textContent=plan+' · '+status;$('businessPlanExpiry').textContent=value.access.expiresAt?'Validade: '+new Date(value.access.expiresAt).toLocaleString('pt-MZ',{timeZone:'Africa/Maputo'}):value.access.mode==='pilot'?'O painel continua em modo piloto. Ainda não há cobrança automática.':'A ativação é confirmada pela administração.';
  $('requestAccess').hidden=value.access.mode==='pilot';
  $('requestAccess').disabled=value.activationPending;
  $('requestAccess').textContent=value.access.status==='pending'?'Pedir activação':'Pedir renovação';
  $('businessAccessMessage').textContent=value.activationPending?'Pedido guardado. Aguarda a confirmação da equipa. Não houve cobrança.':value.access.mode==='pilot'?'':'A confirmação é manual. O pedido não gera uma cobrança.';readonly();
 }
 $('openAccessMenu').onclick=()=>window.openAccountMenu('Conta');
 $('requestAccess').onclick=async()=>{const button=$('requestAccess');button.disabled=true;try{const result=await request('/account/access-request',{method:'POST',body:'{}'});account.activationPending=true;$('businessAccessMessage').textContent=result.message;}catch(error){$('businessAccessMessage').textContent=error.message;}finally{button.disabled=Boolean(account?.activationPending);}};
 async function businesses(reset=true){try{if(reset){adminAfter=null;adminRows=[];}const result=await request('/admin/businesses'+(adminAfter?'?after='+encodeURIComponent(adminAfter):''));adminRows.push(...result.businesses);adminAfter=result.after;$('moreBusinesses').hidden=!adminAfter;
  $('platformBusinesses').innerHTML=adminRows.map(row=>'<article class="admin-business"><strong>'+escape(row.email || row.uid)+'</strong><small>'+escape(row.access.status)+' · '+escape(row.access.planId)+(row.activationRequestStatus==='pending'?' · Pedido de ativação pendente':'')+'</small><div class="cloud-actions"><button class="btn-ghost" data-grant="'+escape(row.uid)+'">Gerir acesso</button><button class="btn-ghost" data-health="'+escape(row.uid)+'">Ver integrações</button></div><p id="health_'+escape(row.uid)+'" class="muted"></p></article>').join('');
  for(const button of dialog.querySelectorAll('[data-grant]'))button.onclick=()=>{const row=adminRows.find(row=>row.uid===button.dataset.grant);$('subscriptionForm').hidden=false;$('subscriptionForm').dataset.revision=String(row.access.revision);$('subscriptionUid').value=row.uid;$('subscriptionPlan').replaceChildren(...account.plans.map(plan=>new Option(plan.name,plan.id)));$('subscriptionPlan').value=row.access.planId;$('subscriptionStatus').value=['active','trial','suspended'].includes(row.access.status)?row.access.status:'active';$('subscriptionExpiry').value=row.access.expiresAt?new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Maputo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(row.access.expiresAt)):'';$('subscriptionReference').value='';$('subscriptionAmount').value='';$('subscriptionForm').scrollIntoView({block:'start'});};
  for(const button of dialog.querySelectorAll('[data-health]'))button.onclick=async()=>{try{$('health_'+button.dataset.health).textContent=await diagnose(button.dataset.health);}catch(error){$('platformAdminMessage').textContent=error.message;}};
 }catch(error){$('platformAdminMessage').textContent=error.message;}}
 $('openPlatformAdmin').onclick=async()=>{dialog.showModal();$('platformAdminMessage').textContent='';try{const health=await request('/admin/health');$('platformHealth').textContent='Modo: '+health.mode+' · Cobrança automática: não · Documentos legais: '+(health.legalApproved?'publicados':'a rever');await businesses();}catch(error){$('platformAdminMessage').textContent=error.message;}};
 $('reloadBusinesses').onclick=()=>businesses();$('moreBusinesses').onclick=()=>businesses(false);
 $('subscriptionForm').onsubmit=async event=>{event.preventDefault();if(!$('subscriptionForm').reportValidity())return;const button=$('subscriptionForm').querySelector('[type="submit"]');button.disabled=true;
  try{const body={requestId:crypto.randomUUID(),revision:Number($('subscriptionForm').dataset.revision),planId:$('subscriptionPlan').value,status:$('subscriptionStatus').value,expiresOn:$('subscriptionExpiry').value,method:$('subscriptionMethod').value,reference:$('subscriptionReference').value,...($('subscriptionAmount').value?{amount:Number($('subscriptionAmount').value)}:{})};await request('/admin/businesses/'+encodeURIComponent($('subscriptionUid').value)+'/subscription',{method:'POST',body:JSON.stringify(body)});$('subscriptionForm').hidden=true;$('platformAdminMessage').textContent='Acesso atualizado e alteração registada.';await businesses();await reload();}
  catch(error){$('platformAdminMessage').textContent=error.message;}finally{button.disabled=false;}
 };
 $('loadPlatformAudit').onclick=async()=>{try{const result=await request('/admin/audit');$('platformAudit').replaceChildren(...result.events.map(event=>{const p=document.createElement('p');p.textContent=event.at+' · '+event.action+' · Equipa '+event.actorId+' · Negócio '+event.targetUid+' · '+(event.next?.status || '');return p;}));}catch(error){$('platformAdminMessage').textContent=error.message;}};
 async function reload(){const value=await request('/account');apply(value);return value;}
 window.addEventListener('account-access-changed',()=>void reload());
 return {apply,reload,canWrite:()=>account?.access.canWrite!==false,reset(){technical.close();support.hidden=true;$('subscriptionForm').reset();$('subscriptionForm').hidden=true;$('businessCode').textContent='';deliverySettings.reset();account=null;notice.hidden=true;$('openPlatformAdmin').hidden=true;dialog.close();$('platformBusinesses').replaceChildren();$('platformAudit').replaceChildren();adminRows=[];}};
}
