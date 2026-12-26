import {infoButton} from './info.mjs';
import {brandPanel,compactCatalog} from './brand.mjs';
import {initWorkspace} from './interface.mjs';
import {initStaffTools} from './staff-tools.mjs';
import {initGuidance} from './guidance.mjs';
import {initDeliverySettings} from './delivery-settings.mjs';
import {initPrivacyTools} from './privacy-tools.mjs';
const $=id=>document.getElementById(id);
export function initBusinessTools({request,refresh,exportSnapshot,authenticate,deleteLogin}){
 let account=null;
 const deliverySettings=initDeliverySettings({request,refresh});
 const privacy=initPrivacyTools({request,exportSnapshot,authenticate,deleteLogin});
 const card=document.createElement('section');card.className='business-card';card.innerHTML='<div class="mini-heading"><h3>Plano e acesso</h3></div><p id="businessPlanDescription"></p><p class="muted" id="businessPlanExpiry"></p><div class="cloud-actions"><button class="btn-ghost" id="requestAccess">Pedir ativação ou renovação</button><button class="btn-ghost" id="openPlatformAdmin" hidden>Administração</button></div><p id="businessAccessMessage" role="status"></p>';$('accountPaneConta').prepend(card);
 card.id='accessCard';
 card.querySelector('.mini-heading').append(infoButton('Plano e acesso',()=>account?.access.mode==='pilot'
  ?'Estás a usar a versão piloto do painel. Ainda não há cobrança automática.'
  :'A equipa confirma a activação e as renovações. Enviar um pedido não gera uma cobrança.'));
 const notice=document.createElement('div');notice.id='readOnlyNotice';notice.className='access-notice';notice.hidden=true;notice.setAttribute('role','status');notice.innerHTML='<span>O acesso está apenas para consulta. Podes consultar e exportar os teus dados.</span><button class="btn-ghost" id="openAccessMenu">Ver plano</button>';document.querySelector('.wrap header')?.after(notice);if(!notice.isConnected)document.querySelector('.wrap').prepend(notice);
 const build=document.createElement('small');
 build.id='workspaceBuild';
 build.textContent='Versão '+document.querySelector('meta[name="painel-build"]').content;
 $('accountPaneConta').append(build);
 const guidance=initGuidance(request);
 const workspace=initWorkspace();
 compactCatalog();
 brandPanel();
 let themeSession=0;
 const staff=initStaffTools({request,reload});
 const link=document.createElement('a');
 link.href='/equipa/';
 link.textContent='Área da equipa ↗';
 link.hidden=true;
 link.target='_blank';
 link.rel='noopener';
 card.querySelector('.cloud-actions').append(link);
 const teamLink=link.cloneNode(true);
 teamLink.className='team-link';
 $('businessCode').parentElement.append(teamLink);
 function readonly(){
  const disabled=account?.access.canWrite===false;
  for(const formId of ['vendaForm','adForm','outroForm','opForm','produtoForm','scheduleForm','reconcileForm']){
   const form=$(formId);if(!form)continue;for(const input of form.querySelectorAll('input,select,textarea,button:not(.info-button)')){if(disabled && !input.disabled){input.disabled=true;input.dataset.accessDisabled='true';}else if(!disabled && input.dataset.accessDisabled){input.disabled=false;delete input.dataset.accessDisabled;}}
  }
  const selector='[onclick^="markStatus"],[onclick^="delete"],[onclick^="editVenda"],[onclick^="editProduto"],[onclick^="editAd"],[onclick^="editOutro"],[onclick^="editOp"],[onclick^="window.openReschedule"],[onclick^="mover"],#connectShopify,#connectMeta,#syncShopify,#syncMeta,#disconnectShopify,#disconnectMeta,#chooseMetaAccount,#verifyOrderCounts,#importReportHistory,#stopReportHistory,#summaryNewOrder,#summaryReschedule,#summaryCarryButton,#carryOrdersButton,#registerExpense,#addCatalogProduct,#linkShopifyProducts,#catalogLinkSave,#reconcileNames,#shopifyNativeImportBtn,#shopifyNativeFile,#cloudImport,[onclick^="importarBackup"],[onclick^="guardarMapeamentoShopify"]';
  for(const button of document.querySelectorAll(selector)){if(disabled && !button.disabled){button.disabled=true;button.dataset.accessDisabled='true';}else if(!disabled && button.dataset.accessDisabled){button.disabled=false;delete button.dataset.accessDisabled;}}
 }
 let pending=false;new MutationObserver(()=>{if(pending)return;pending=true;queueMicrotask(()=>{pending=false;readonly();});}).observe(document.body,{childList:true,subtree:true});
 function apply(value){
  if(account?.uid!==value.uid){
   const current=++themeSession;
   // Respostas de sessões anteriores não alteram o tema da loja.
   request('/account/appearance').then(theme=>{if(themeSession===current)brandPanel(theme);}).catch(()=>{});
  }
  account=value;guidance(value);workspace.update(value);staff.apply(value);teamLink.hidden=link.hidden=!value.canDiagnose;deliverySettings.apply(value);privacy.apply(value);notice.querySelector('span').textContent=value.access.legalRequired?'Lê os termos e a privacidade publicados no menu de conta para continuar.':'O acesso está apenas para consulta. Podes consultar e exportar os teus dados.';notice.hidden=value.access.canWrite;
  const status={pilot:'Piloto',pending:'Aguarda ativação',active:'Ativo',trial:'Teste autorizado',expired:'Validade terminada',suspended:'Suspenso'}[value.access.status] || value.access.status;
  const plan=value.plans.find(plan=>plan.id===value.access.planId)?.name || value.access.planId;
  $('businessPlanDescription').textContent=(plan && plan!==status?plan+' · ':'')+status;
  $('businessPlanDescription').dataset.access=value.access.status;
  $('businessPlanExpiry').textContent=value.access.expiresAt?'Validade até '+new Date(value.access.expiresAt).toLocaleString('pt-MZ',{timeZone:'Africa/Maputo'}):'';
  $('requestAccess').hidden=value.access.mode==='pilot';
  $('requestAccess').disabled=value.activationPending;
  $('requestAccess').textContent=value.access.status==='pending'?'Pedir activação':'Pedir renovação';
  $('businessAccessMessage').textContent=value.activationPending?'Pedido guardado. Aguarda a confirmação da equipa. Não houve cobrança.':'';readonly();
 }
 $('openAccessMenu').onclick=()=>window.openAccountMenu('Conta');
 $('requestAccess').onclick=async()=>{const button=$('requestAccess');button.disabled=true;try{const result=await request('/account/access-request',{method:'POST',body:'{}'});account.activationPending=true;$('businessAccessMessage').textContent=result.message;}catch(error){$('businessAccessMessage').textContent=error.message;}finally{button.disabled=Boolean(account?.activationPending);}};
 async function reload(){const value=await request('/account');apply(value);return value;}
 window.addEventListener('account-access-changed',()=>void reload());
 return {apply,reload,canWrite:()=>account?.access.canWrite!==false,reset(){
  themeSession++;brandPanel();workspace.reset();staff.reset();teamLink.hidden=link.hidden=true;$('businessCode').textContent='';
  deliverySettings.reset();account=null;notice.hidden=true;
 }};
}
