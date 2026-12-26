import {infoButton} from './info.mjs';
import {effectiveSales,completedSale} from './sales.mjs';
import {deliveryAllocations,needsDeliveryAmount} from './delivery.mjs';
const $=id=>document.getElementById(id);
export function initDeliverySettings({request,refresh}){
 let policy=null,owner=null,canWrite=false,legacyAmount=0,autoFee=null;
 let editedRevision=null,conflict=false,busy=false;
 const card=document.createElement('section');
 card.id='deliverySettings';
 card.className='business-card';
 card.innerHTML=`
  <form id="deliveryPolicyForm">
   <div class="delivery-policy-row">
    <h3><label for="deliveryPolicyEnabled">Taxa de entrega padrão</label></h3>
    <span class="chart-mode">
     <input type="checkbox" role="switch" id="deliveryPolicyEnabled" aria-controls="deliveryPolicyFields deliveryPolicyConfirm">
     <span aria-hidden="true"></span>
    </span>
   </div>
   <div id="deliveryPolicyFields" hidden>
    <label for="deliveryPolicyAmount">Valor por entrega (MT)</label>
    <input id="deliveryPolicyAmount" type="number" inputmode="decimal" min="0" max="1000000" step="0.01" disabled>
    <button type="submit" class="btn-primary">Guardar taxa</button>
   </div>
   <div id="deliveryPolicyConfirm" hidden>
    <p id="deliveryPolicyQuestion"></p>
    <button type="button" id="keepDeliveryPolicy" class="btn-ghost">Manter taxa</button>
    <button type="button" id="removeDeliveryPolicy" class="btn-primary">Desligar taxa</button>
   </div>
   <p id="deliveryPolicyMessage" role="status"></p>
   <button type="button" id="reloadDeliveryPolicy" class="btn-ghost" hidden>Consultar taxa actual</button>
  </form>`;
 card.querySelector('h3').after(infoButton('Taxa de entrega padrão',
  'É o valor que pagas ao entregador por pedido concluído, mesmo que leve vários produtos. Podes indicar outro valor no próprio pedido. A taxa aplica-se às próximas conclusões. Os custos já guardados mantêm-se e os pedidos antigos importados já concluídos ficam de fora.'));
 $('accountPaneConta').append(card);
 const form=$('deliveryPolicyForm'),toggle=$('deliveryPolicyEnabled'),amount=$('deliveryPolicyAmount');
 const submit=form.querySelector('[type=submit]'),remove=$('removeDeliveryPolicy'),keep=$('keepDeliveryPolicy');
 const message=$('deliveryPolicyMessage'),reload=$('reloadDeliveryPolicy');
 const feeDialog=document.createElement('dialog');feeDialog.className='app-dialog';feeDialog.id='completionDeliveryDialog';feeDialog.setAttribute('aria-labelledby','completeDeliveryTitle');feeDialog.innerHTML='<div class="dialog-head"><h2 id="completeDeliveryTitle">Custo da entrega</h2><button type="button" class="dialog-close" aria-label="Fechar custo da entrega">×</button></div><form class="dialog-body delivery-cost-form"><p>Quanto pagaste ao entregador por este pedido?</p><label for="completeDeliveryAmount">Valor da entrega (MT)</label><input id="completeDeliveryAmount" type="number" min="0" max="1000000" step="0.01" inputmode="decimal" required><p class="muted">Conta uma vez por pedido. Se não houve custo, coloca 0.</p><div class="schedule-actions"><button type="button" class="btn-ghost">Voltar</button><button type="submit" class="btn-primary">Guardar e concluir</button></div></form>';document.body.append(feeDialog);
 let resolveFee=null;
 feeDialog.addEventListener('close',()=>{resolveFee?.(null);resolveFee=null;});
 for(const button of feeDialog.querySelectorAll('button[type=button]'))button.onclick=()=>feeDialog.close();
 feeDialog.querySelector('form').onsubmit=event=>{event.preventDefault();if(!event.target.reportValidity())return;const resolve=resolveFee;resolveFee=null;resolve?.(Number($('completeDeliveryAmount').value));feeDialog.close();};
 window.askCompletionDelivery=async(row,rows)=>{
  if(!needsDeliveryAmount(row,rows,policy))return undefined;
  if(feeDialog.open)return null;
  $('completeDeliveryAmount').value='';feeDialog.showModal();$('completeDeliveryAmount').focus();return new Promise(resolve=>{resolveFee=resolve;});
 };
 const cancelDialog=document.createElement('dialog');cancelDialog.id='cancellationCostDialog';cancelDialog.className='app-dialog';cancelDialog.setAttribute('aria-labelledby','cancellationCostTitle');cancelDialog.innerHTML='<div class="dialog-head"><h2 id="cancellationCostTitle">Cancelar pedido</h2><button type="button" class="dialog-close" aria-label="Fechar cancelamento">×</button></div><form class="dialog-body delivery-cost-form"><p>Houve algum gasto com este pedido, como entrega ou transporte?</p><label for="cancellationCostChoice">Houve algum gasto?</label><select id="cancellationCostChoice" required><option value="">Escolhe uma opção</option><option value="no">Não houve gasto</option><option value="yes">Sim, houve gasto</option></select><div id="cancellationAmountField" hidden><label for="cancellationCostAmount">Quanto gastaste no total (MT)?</label><input id="cancellationCostAmount" type="number" min="0.01" max="1000000" step="0.01" inputmode="decimal"></div><p class="muted">O gasto entra em Outros nos Resultados, uma vez por pedido. A taxa padrão não é aplicada ao cancelamento.</p><div class="schedule-actions"><button type="button" class="btn-ghost">Voltar</button><button type="submit" class="btn-primary">Confirmar cancelamento</button></div></form>';document.body.append(cancelDialog);
 let resolveCancellation=null;
 cancelDialog.addEventListener('close',()=>{resolveCancellation?.(null);resolveCancellation=null;});
 for(const button of cancelDialog.querySelectorAll('button[type=button]'))button.onclick=()=>cancelDialog.close();
 const syncCancellation=()=>{const yes=$('cancellationCostChoice').value==='yes';$('cancellationAmountField').hidden=!yes;$('cancellationCostAmount').disabled=!yes;$('cancellationCostAmount').required=yes;if(yes)$('cancellationCostAmount').focus();};
 $('cancellationCostChoice').onchange=syncCancellation;
 cancelDialog.querySelector('form').onsubmit=event=>{event.preventDefault();if(!event.target.reportValidity())return;const value=$('cancellationCostChoice').value==='yes'?Number($('cancellationCostAmount').value):0,resolve=resolveCancellation;resolveCancellation=null;resolve?.(value);cancelDialog.close();};
 window.askCancellationCost=async(row,rows)=>{if(cancelDialog.open)return null;const existing=rows.find(item=>(item.id===row.id || (row.shopifyOrderId && item.shopifyOrderId===row.shopifyOrderId)) && Number.isFinite(item.cancellationCost));cancelDialog.querySelector('form').reset();$('cancellationCostChoice').value=existing?(existing.cancellationCost>0?'yes':'no'):'';$('cancellationCostAmount').value=existing?.cancellationCost>0?String(existing.cancellationCost):'';syncCancellation();cancelDialog.showModal();$('cancellationCostChoice').focus();return new Promise(resolve=>{resolveCancellation=resolve;});};
 const input=$('vComissao'),mode=document.createElement('select');mode.id='vDeliveryFeeMode';mode.setAttribute('aria-label','Custo de entrega do pedido');mode.innerHTML='<option value="auto">Usar taxa padrão</option><option value="manual">Definir valor deste pedido</option><option value="legacy" hidden>Manter custo já registado</option>';input.before(mode);input.closest('.field').querySelector('label').textContent='Custo de entrega por pedido (MT)';
 const clearFee=document.createElement('button');clearFee.id='clearOrderDeliveryFee';clearFee.type='button';clearFee.className='btn-ghost';clearFee.textContent='Retirar custo deste pedido';input.after(clearFee);clearFee.onclick=()=>{mode.value='manual';autoFee=null;input.value='0';syncMode();};
 const cancellationField=document.createElement('div');cancellationField.className='field';cancellationField.hidden=true;cancellationField.innerHTML='<label for="vCancellationCost">Gasto no cancelamento (MT)</label><input id="vCancellationCost" disabled type="number" min="0" max="1000000" step="0.01" inputmode="decimal"><label for="vCancellationCostDate">Data do gasto</label><input id="vCancellationCostDate" disabled type="date"><small class="muted">Coloca 0 para retirar um gasto registado por engano. Conta uma vez por pedido.</small>';input.closest('.field').after(cancellationField);
 function syncMode(){
  const manual=mode.value==='manual';
  mode.options[0].textContent=autoFee!==null?'Taxa guardada: '+autoFee.toLocaleString('pt-MZ')+' MT':
   policy?.enabled?'Taxa padrão: '+policy.amount.toLocaleString('pt-MZ')+' MT':'Indicar ao concluir';
  mode.querySelector('[value=legacy]').textContent='Manter custo de '+legacyAmount.toLocaleString('pt-MZ')+' MT';
  input.readOnly=input.hidden=!manual;
  clearFee.hidden=!manual && !(mode.value==='legacy'?legacyAmount>0:autoFee>0);
  if(mode.value==='auto')input.value=String(autoFee ?? (policy?.enabled?policy.amount:0));
  if(mode.value==='legacy')input.value=String(legacyAmount);
 }
 mode.onchange=syncMode;$('vendaForm').addEventListener('reset',()=>queueMicrotask(()=>{autoFee=null;cancellationField.hidden=true;for(const field of cancellationField.querySelectorAll('input')){field.required=false;field.disabled=true;}syncMode();}));
 window.configureDeliveryEditor=(row=null,rows=[])=>{const cancellation=rows.find(item=>row && (item.id===row.id || (row.shopifyOrderId && item.shopifyOrderId===row.shopifyOrderId)) && item.cancellationCost!==undefined);cancellationField.hidden=!row || (row.status!=='cancelado' && row.cancellationCost===undefined);for(const field of cancellationField.querySelectorAll('input')){field.disabled=cancellationField.hidden;field.required=!cancellationField.hidden;} $('vCancellationCost').value=String(row?.cancellationCost ?? cancellation?.cancellationCost ?? 0);$('vCancellationCostDate').value=row?.cancellationCostDate || cancellation?.cancellationCostDate || new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Maputo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const group=row?effectiveSales(rows).filter(item=>item.id===row.id || (row.shopifyOrderId && item.shopifyOrderId===row.shopifyOrderId)):[];autoFee=row?.deliveryFeeMode==='auto' && Number.isFinite(row.deliveryFee)?row.deliveryFee:null;legacyAmount=group.reduce((sum,item)=>sum+(item.comissao || 0),0);const legacy=(legacyAmount>0 && row?.deliveryFeeMode!=='manual') || (row && completedSale(row) && row.deliveryFeeMode===undefined);mode.querySelector('[value=legacy]').hidden=!legacy;mode.value=row?.deliveryFeeMode==='manual'?'manual':legacy?'legacy':'auto';syncMode();if(row){if(mode.value==='manual'){const allocations=deliveryAllocations(group);input.value=String(row.deliveryFeeMode==='manual'?row.deliveryFee:group.reduce((sum,item)=>sum+(allocations.get(item.id) || item.comissao || 0),0));}else if(Number.isFinite(row.deliveryFee))input.value=String(row.deliveryFee);}};
 const shortcut=document.createElement('button');shortcut.type='button';shortcut.className='btn-ghost delivery-settings-shortcut';shortcut.textContent='Configurar taxa de entrega';shortcut.onclick=()=>{window.openAccountMenu('Conta');card.scrollIntoView({block:'start'});};$('metGastoEntrega').closest('.card').append(shortcut);
 function policyControls(){
  const disabled=!canWrite || busy || conflict;
  const confirm=!toggle.checked && policy?.enabled===true && !conflict;
  toggle.disabled=disabled;
  $('deliveryPolicyFields').hidden=!toggle.checked;
  amount.disabled=disabled || !toggle.checked;
  amount.required=!amount.disabled;
  submit.hidden=!canWrite;
  submit.disabled=amount.disabled || (policy?.enabled && amount.valueAsNumber===policy.amount);
  $('deliveryPolicyConfirm').hidden=!confirm;
  remove.disabled=keep.disabled=disabled || !confirm;
  reload.hidden=!conflict;
  reload.disabled=busy;
  if(confirm)$('deliveryPolicyQuestion').textContent='Desligar a taxa de '+policy.amount.toLocaleString('pt-MZ')+' MT? Os custos anteriores mantêm-se.';
 }
 function showPolicy(){
  editedRevision=null;
  conflict=false;
  toggle.checked=policy?.enabled===true;
  amount.value=toggle.checked?String(policy.amount):'';
  message.textContent='';
  policyControls();
 }
 function stalePolicy(){
  conflict=true;
  message.textContent='A taxa mudou noutro dispositivo. Consulta a taxa actual antes de guardar.';
  policyControls();
 }
 function apply(account){
  if(owner!==account.uid){
   owner=account.uid;
   busy=false;
   editedRevision=null;
   policy=null;
  }
  canWrite=account.access.canWrite;
  // Uma leitura anterior à gravação pode terminar depois dela.
  if((account.deliveryPolicy?.revision || 0)>=(policy?.revision || 0))policy=account.deliveryPolicy || null;
  if(editedRevision===null || !canWrite)showPolicy();
  else if(editedRevision!==(policy?.revision || 0))stalePolicy();
  else policyControls();
  syncMode();
 }
 async function savePolicy(enabled){
  if(!canWrite || busy || conflict || enabled!==toggle.checked)return;
  if(enabled && !form.reportValidity())return;
  if(!enabled && !policy?.enabled)return;
  const current=owner;
  const body={enabled,amount:enabled?amount.valueAsNumber:0,revision:editedRevision ?? policy?.revision ?? 0};
  busy=true;
  message.textContent='A guardar…';
  policyControls();
  try{
   const result=await request('/delivery-policy',{method:'POST',body:JSON.stringify(body)});
   if(owner!==current)return;
   if((policy?.revision || 0)>result.policy.revision)return stalePolicy();
   policy=result.policy;
   showPolicy();
   syncMode();
   message.textContent=enabled?'Taxa guardada.':'Taxa desligada.';
   await refresh();
  }catch(error){
   if(owner!==current)return;
   if(error.status===409)stalePolicy();
   else message.textContent=error.message;
  }finally{
   if(owner===current){
    busy=false;
    policyControls();
    if(!enabled && !conflict)toggle.focus({preventScroll:true});
   }
  }
 }
 form.oninput=()=>{
  editedRevision ??=policy?.revision || 0;
  message.textContent='';
  policyControls();
 };
 form.onsubmit=event=>{
  event.preventDefault();
  if(toggle.checked)void savePolicy(true);
 };
 remove.onclick=()=>savePolicy(false);
 keep.onclick=()=>{
  toggle.checked=true;
  policyControls();
  toggle.focus({preventScroll:true});
 };
 reload.onclick=async()=>{
  const current=owner;
  busy=true;
  policyControls();
  try{
   const latest=await request('/account');
   if(owner!==current || latest.uid!==current)return;
   editedRevision=null;
   apply(latest);
  }catch(error){if(owner===current)message.textContent=error.message;}
  finally{if(owner===current){busy=false;policyControls();}}
 };
 $('accountDialog').addEventListener('close',()=>{
  if(!busy && !conflict)showPolicy();
 });
 return {apply,reset(){
  policy=null;
  owner=null;
  canWrite=busy=false;
  showPolicy();
 }};
}
