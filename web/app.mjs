import {initRecoveryEntry,initRecoverySettings} from './recovery-email.mjs';
import {initProfile} from './profile.mjs';
import {symbol} from './brand.mjs';
import {initImportGuide} from './import-guide.mjs';
import {stockCatalog,stockBalance,restoreStock} from './stock.mjs';
window.stockCatalog=stockCatalog;
window.stockBalance=stockBalance;
import {orderKey,deliveryGroup,deliveryTimeFields,shopifyDeliveryTime,appendAlternateContact} from './orders.mjs';
window.orderKey=orderKey;
window.deliveryGroup=deliveryGroup;
window.deliveryTimeFields=deliveryTimeFields;
window.shopifyDeliveryTime=shopifyDeliveryTime;
window.appendAlternateContact=appendAlternateContact;
import {deliveryAllocations,cancellationAllocations,cancellationRows} from './delivery.mjs';
import {initBusinessTools} from './business-tools.mjs';
import {validateRecord} from './record-schema.mjs';
import {sourceCounts} from './order-reports.mjs';
import {countOrders,csvOrderStatus,completedSale,effectiveSales,saleCost,captureSaleCost} from './sales.mjs';
import {normalizeProduct,productResolver,effectiveExpenseProduct,metaProductResolver} from './catalog.mjs';
import {initAccountMenu,initExperience} from './experience.mjs';
import {initializeApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut,sendEmailVerification,sendPasswordResetEmail,reauthenticateWithCredential,EmailAuthProvider,deleteUser} from 'firebase/auth';
import Chart from 'chart.js/auto';
import {jsPDF} from 'jspdf';
window.deliveryAllocations=deliveryAllocations;window.cancellationAllocations=cancellationAllocations;window.cancellationRows=cancellationRows;
window.resolveExpenseProduct=effectiveExpenseProduct;
window.resolveProductName=(value,products)=>productResolver(products)(value);
window.sourceCounts=sourceCounts;window.effectiveSales=effectiveSales;window.saleCost=saleCost;window.captureSaleCost=captureSaleCost;window.completedSale=completedSale;window.countOrders=countOrders;window.csvOrderStatus=csvOrderStatus;
window.Chart=Chart; window.jspdf={jsPDF};
const startup=document.createElement('section');startup.className='panel';startup.setAttribute('role','status');startup.style.cssText='max-width:440px;margin:12vh auto;padding:26px';startup.textContent='A abrir o painel…';document.body.prepend(startup);
let config=null;
try{const response=await fetch('/api/config',{signal:AbortSignal.timeout(15000)});if(!response.ok)throw new Error('config');config=await response.json();if(!config.firebase?.projectId)config=null;}catch{}
if(!config){startup.replaceChildren();const heading=document.createElement('h1');heading.textContent='Não foi possível abrir o painel';heading.style.fontSize='22px';const text=document.createElement('p');text.textContent='Verifica a ligação à internet e tenta novamente.';text.style.cssText='margin:16px 0;color:var(--sand-dim)';const retry=document.createElement('button');retry.type='button';retry.className='btn-primary';retry.textContent='Tentar novamente';retry.onclick=()=>location.reload();startup.append(heading,text,retry);}
else{
const auth=getAuth(initializeApp(config.firebase));
auth.languageCode='pt';
if(config.emulators)connectAuthEmulator(auth,`http://${location.hostname}:9099`,{disableWarnings:true});
const groups=['fluxo','vendas','produtos','ads','operacional'];
const clean=record=>Object.fromEntries(Object.entries(record).filter(([key])=>key!=='_revision'));
let baseline={},desired={},loaded=false,busy=false,failure=null,mutation=0,user=null,session=0,stateTag=null,lastConnectionsCheck=0,countAuditBusy=false,countAuditAutoTried=false,shopifyAuditInfo=null,platformUi=null,historyBusy=false,historyCancelled=false;
const wrap=document.querySelector('.wrap');wrap.hidden=true;
const style=document.createElement('style');style.textContent=`
[hidden]{display:none!important}.cloud-login{max-width:440px;margin:8vh auto;padding:28px;background:var(--panel);border:1px solid var(--panel-line);border-radius:14px}.cloud-login h1{font-size:24px;margin-bottom:12px}.cloud-login p{line-height:1.5;color:var(--sand-dim);font-size:14px}.cloud-login form{display:flex;flex-direction:column;align-items:stretch;margin:20px 0}.cloud-login input{padding:12px;border-radius:8px;border:1px solid var(--panel-line);background:var(--ink-2);color:var(--sand)}.cloud-actions{display:flex;gap:8px;flex-wrap:wrap}.cloud-status{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 18px;padding:12px;border:1px solid var(--panel-line);border-radius:10px;font-size:12px}.cloud-status button{padding:6px 10px}.cloud-message{font-size:13px;line-height:1.5;margin-top:10px;color:var(--gold)}.cloud-help{font-size:13px;color:var(--sand-dim);line-height:1.6;margin-bottom:12px}.cloud-integration input,.cloud-integration select{padding:10px;background:var(--ink-2);color:var(--sand);border:1px solid var(--panel-line);border-radius:8px;max-width:100%}.cloud-integration .cloud-actions{margin-top:12px}
`;document.head.append(style);
const login=document.createElement('main');
// Wait for Firebase to restore the session before accepting input.
login.hidden=true;
login.className='cloud-login commercial-entry';
const entryIcons={
 email:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 7 5a2 2 0 0 0 2 0l7-5"/>',
 lock:'<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v1"/>',
 eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 hidden:'<path d="m3 3 18 18M9 5.5C17 3 22 12 22 12s-.7 1.3-2 2.8M6 7c-2.5 2-4 5-4 5s5 9 13 6.5M10 10a3 3 0 0 0 4 4"/>',
 arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M7 15h2m4 0h2"/>',
 time:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 done:'<path d="M21 11v1a9 9 0 1 1-5-8M8 11l4 4 9-10"/>',
 again:'<path d="M3 5v5h5M4 10a8.5 8.5 0 1 1 .5 6M12 8v5l3 2"/>',
 shop:'<path d="M5 8h14l2 13H3ZM9 9V6a3 3 0 1 1 6 0v3"/>',
 ads:'<path d="M20 18c-4.5 0-8-12-12-12S2 12 2 15a3 3 0 0 0 3 3c4 0 7-12 12-12 3 0 5 6 5 9 0 2-1 3-2 3Z"/>'
};
const entryIcon=name=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${entryIcons[name]}</svg>`;
login.innerHTML=`
  <section class="entry-access" aria-labelledby="entryTitle">
    <div class="entry-wordmark"><span class="business-mark" aria-hidden="true">${symbol()}</span> Painel do Negócio</div>
    <div class="entry-signin">
      <h1 id="entryTitle">Entra no teu painel</h1>
      <p id="entryHint">Usa os dados da tua conta para continuar.</p>
      <form id="cloudLoginForm" aria-labelledby="entryTitle">
        <label for="cloudEmail">Email</label>
        <div class="entry-field">${entryIcon('email')}
          <input id="cloudEmail" type="email" autocomplete="username" placeholder="nome@exemplo.com" spellcheck="false" required>
        </div>
        <div class="entry-password-label">
          <label for="cloudPassword">Palavra-passe</label>
          <button type="button" id="cloudReset">Recuperar acesso</button>
        </div>
        <div class="entry-field">${entryIcon('lock')}
          <input id="cloudPassword" type="password" minlength="8" autocomplete="current-password" placeholder="A tua palavra-passe" required>
          <button id="entryReveal" type="button" aria-controls="cloudPassword" aria-label="Mostrar palavra-passe">${entryIcon('eye')}</button>
        </div>
        <button class="entry-submit" type="submit"><span>Entrar</span>${entryIcon('arrow')}</button>
      </form>
      <div id="cloudLoginMessage" class="cloud-message" role="status"></div>
      <div class="entry-signup"><span>Ainda não tens conta?</span><button type="button" id="cloudSignup">Criar conta</button></div>
    </div>
  </section>
  <section class="entry-product" aria-labelledby="entryProductTitle">
    <div class="entry-overview">
      <p class="entry-category">Pagamento na entrega</p>
      <h2 id="entryProductTitle">Do pedido<br><em>à entrega.</em></h2>
      <svg class="entry-parcel" aria-hidden="true" viewBox="0 0 180 156" fill="none">
        <path d="M8 124q13 12 54 10t14-14c-24-7-20 20 29 16s42-38 62-47" stroke="#95efd1" stroke-width="1.6" stroke-dasharray="5 5" stroke-linecap="round"/>
        <circle cx="8" cy="124" r="4" stroke="#95efd1" stroke-width="2"/>
        <path d="M167 90c-5-6-12-13-12-19a12 12 0 0 1 24 0c0 6-8 14-12 19Z" fill="#8ef4ce"/>
        <circle cx="167" cy="71" r="4.5" fill="#0c4a3d"/>
        <g class="entry-box" stroke-linejoin="round">
          <path d="M39 37 90 12l51 25-51 26Z" fill="#ccffe5"/>
          <path d="m39 37 51 26v54L39 90Z" fill="#66d7ac"/>
          <path d="M141 37 90 63v54l51-27Z" fill="#26a783"/>
          <path d="m59 27 11-5 51 25-11 6Z" fill="#8eeac2"/>
          <path d="M110 53 121 47v21l-5-1-6 7Z" fill="#12816a"/>
          <path d="m49 63 25 13v18L49 81Z" fill="#dcfff0"/>
          <path d="m54 71 14 7m-14-2 9 5" stroke="#2b967a" stroke-width="2" stroke-linecap="round"/>
        </g>
      </svg>
      <p class="entry-description">Organiza os pedidos, acompanha o stock e vê quanto ganhas depois de pagar as despesas.</p>
    </div>
    <div class="entry-preview">
      <div class="entry-preview-head"><strong>${entryIcon('calendar')} Agenda de entregas</strong><span>Exemplo</span></div>
      <div class="entry-preview-row">${entryIcon('time')}<div><strong>Pedido #1042</strong><small>Maputo · 10:30</small></div><span class="entry-badge pending">Pendente</span></div>
      <div class="entry-preview-row">${entryIcon('done')}<div><strong>Pedido #1038</strong><small>Matola · 14:00</small></div><span class="entry-badge completed">Concluído</span></div>
      <div class="entry-preview-row">${entryIcon('again')}<div><strong>Pedido #1035</strong><small>Maputo · Amanhã</small></div><span class="entry-badge rescheduled">Remarcado</span></div>
    </div>
    <div class="entry-integrations">Integrações <span>${entryIcon('shop')} Shopify</span><span>${entryIcon('ads')} Meta Ads</span></div>
  </section>`;
document.body.prepend(login);
const sessionNotice=document.createElement('section');sessionNotice.className='cloud-login';sessionNotice.hidden=true;sessionNotice.innerHTML='<h1>A abrir a tua conta</h1><p id="sessionLoadMessage" role="status">A carregar os dados do negócio…</p><div class="cloud-actions"><button type="button" class="btn-primary" id="sessionLoadRetry" hidden>Tentar novamente</button><button type="button" class="btn-ghost" id="sessionSwitchAccount">Entrar noutra conta</button></div>';login.after(sessionNotice);
document.getElementById('sessionLoadRetry').onclick=()=>{if(auth.currentUser)void loadSession(auth.currentUser);};
document.getElementById('sessionSwitchAccount').onclick=()=>signOut(auth);
initAccountMenu();
const profile=initProfile({request:api,recover:recoverAccess});
const clearRecovery=initRecoverySettings(auth,api);
const status=text=>{const element=document.getElementById('cloudSaveStatus');element.textContent=text;element.dataset.state=text==='Dados guardados'?'saved':text==='A guardar…' || text==='A carregar…'?'saving':'error';const label=document.getElementById('accountSaveLabel');if(label)label.textContent=text==='Dados guardados'?'Guardado automaticamente':text;};
function loginMessage(text,sent=false){
 const output=document.getElementById('cloudLoginMessage');
 output.textContent=text;
 output.dataset.state=sent?'sent':'';
}
function authMessage(error){if(['auth/user-not-found','auth/wrong-password','auth/invalid-credential'].includes(error.code))return 'Email ou palavra-passe incorrectos.';return ({'auth/email-already-in-use':'Este email já tem uma conta.','auth/weak-password':'Usa uma palavra-passe com pelo menos 8 caracteres.','auth/too-many-requests':'Aguarda alguns minutos antes de tentares novamente.','auth/network-request-failed':'Não foi possível contactar o serviço de login.'})[error.code] || 'Não foi possível entrar. Verifica os dados e a ligação.';}
async function api(path,options={}){
 if(!navigator.onLine)throw new Error('Sem ligação à internet. Volta a tentar quando a ligação regressar.');
 const token=await auth.currentUser?.getIdToken();if(!token)throw new Error('Entre novamente na sua conta.');
 const response=await fetch('/api'+path,{...options,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,...(path.split('?')[0]==='/state' && stateTag?{'If-None-Match':stateTag}:{}),...options.headers},signal:AbortSignal.timeout(60000)});
 if(response.status===304)return null;
 if(path.split('?')[0]==='/state' && response.ok)stateTag=response.headers.get('ETag');
 const body=await response.json();if(!response.ok)throw Object.assign(new Error(body.error || 'Operação recusada.'),{status:response.status,diagnosticCode:body.code});return body;
}
async function loadSnapshot(){
 for(let attempt=0;attempt<3;attempt++){
  try{
   const manifest=await api('/state?manifest=1');if(!manifest)return null;
   const result=Object.fromEntries(groups.map(name=>[name,[]]));
   for(const name of groups){let after=null;do{const params=new URLSearchParams({version:String(manifest.version),...(after?{after}:{})});const part=await api('/state/'+name+'?'+params);result[name].push(...part.records);after=part.after;}while(after);}
   const check=await api('/state?manifest=1');if(check && (check.version!==manifest.version || check.ownerId!==manifest.ownerId)){stateTag=null;continue;}
   return result;
  }catch(error){if(error.status!==409)throw error;stateTag=null;}
 }
 throw new Error('Os dados estão a mudar rapidamente. Aguarda a sincronização e tenta novamente.');
}
const clone=value=>structuredClone(value);
function adopt(snapshot){baseline=clone(snapshot);desired=Object.fromEntries(groups.map(name=>[name,snapshot[name].map(clean)]));}
function changed(name){
 const previous=new Map((baseline[name] || []).map(record=>[record.id,record]));const changes=[];
 for(const record of desired[name] || []){const old=previous.get(record.id);previous.delete(record.id);if(!old || JSON.stringify(clean(old))!==JSON.stringify(record))changes.push({id:record.id,revision:old?._revision || 0,record:clone(record)});}
 for(const old of previous.values())changes.push({id:old.id,revision:old._revision,record:null});return changes;
}
function dirty(){return groups.some(name=>changed(name).length);}
async function flush(){
 if(busy)return;busy=true;const activeSession=session;
 try{
  for(const name of groups){while(changed(name).length){
   const changes=[];let bytes=0;for(const change of changed(name)){const size=new TextEncoder().encode(JSON.stringify(change)).length;if(changes.length && (changes.length>=5 || bytes+size>700000))break;changes.push(change);bytes+=size;}const result=await api('/data/'+name,{method:'POST',body:JSON.stringify({changes})});
   if(activeSession!==session)return;
   const revisions=new Map(result.revisions.map(r=>[r.id,r.revision])),records=new Map(baseline[name].map(r=>[r.id,r]));
   for(const change of changes){if(change.record===null)records.delete(change.id);else {const canonical=result.revisions.find(row=>row.id===change.id)?.record || change.record;records.set(change.id,{...canonical,_revision:revisions.get(change.id)});const index=desired[name].findIndex(row=>row.id===change.id);if(index>=0 && JSON.stringify(desired[name][index])===JSON.stringify(change.record))desired[name][index]=clone(canonical);};}
   baseline[name]=[...records.values()];
  }}
  window.applyCloudState?.(desired);failure=null;document.getElementById('cloudRetry').hidden=true;status('Dados guardados');
 }catch(error){if(activeSession!==session)return;failure=error;status('Não guardado: '+error.message);document.getElementById('cloudRetry').hidden=false;}
 finally{busy=false;if(!failure && dirty())void flush();else if(!failure)window.refreshCloudMetrics?.();}
}
window.cloudBackend={
 canWrite:()=>platformUi?.canWrite()!==false,
 preferenceKey:key=>`${key}:${auth.currentUser?.uid || "anonymous"}`,
 async shopifyConnected(){if(shopifyConnectionKnown!==null)return shopifyConnectionKnown;await connections();return shopifyConnectionKnown;},
 ready:()=>!dirty() && !busy && !failure,
 catalogPage:after=>api('/shopify/products'+(after?'?'+new URLSearchParams({after}):'')),
 async linkCatalog(bindings){if(dirty() || busy)throw new Error('Aguarda a gravação dos dados.');const result=await api('/shopify/products/link',{method:'POST',body:JSON.stringify({bindings:bindings.map(item=>({...item,revision:baseline.produtos.find(row=>row.id===item.productId)?._revision || 0}))})});await refresh();return result;},
 // A pesquisa do formulário devolve só o saldo, sem copiar as imagens do catálogo a cada tecla.
 orderProduct(key){
  const products=desired.produtos || [];
  const matches=products.filter(p=>[p.nome,...(p.aliases || [])].some(name=>normalizeProduct(name)===key));
  if(matches.length!==1)return null;
  const [p]=matches;
  const product=p.stockSince>0?stockCatalog(products,desired.vendas || []).find(x=>x.id===p.id):p;
  return {units:(product.locais || []).reduce((sum,r)=>sum+r.quantidade,0),automatic:product.stockSince!==undefined};
 },
 read:name=>clone(desired[name] || []),
 save(name,records){if(platformUi && !platformUi.canWrite()){status('Acesso apenas para consulta. Pede a renovação no menu de conta.');return false;}desired[name]=clone(records);mutation++;status('A guardar…');if(!failure)void flush();},
 async saveCompletionDelivery(records){
  if(this.save('vendas',records)===false)throw new Error('Não foi possível guardar os custos do pedido.');
  const deadline=Date.now()+30000;
  while(busy && Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,50));
  if(failure || dirty() || busy)throw new Error(failure?.message || 'Aguarda a gravação dos custos e tenta alterar o estado novamente.');
 },
 async reflectStatus(id,status){
  if(dirty() || busy)throw new Error('Aguarde a gravação dos dados antes de alterar a Shopify.');
  const activeSession=session;let result=await api(`/shopify/orders/${id}/status`,{method:'POST',body:JSON.stringify({status})});
  const apply=result=>{
   if(activeSession!==session || dirty() || busy)return;
   if(!Array.isArray(result.records)){void refresh();return;}
   const next=new Map(baseline.vendas.map(record=>[record.id,record]));for(const record of result.records)next.set(record.id,record);
   baseline.vendas=[...next.values()];desired.vendas=baseline.vendas.map(clean);mutation++;window.applyCloudState(desired);window.refreshCloudMetrics?.();
  };
  apply(result);
  for(let attempt=0;result.pending && attempt<5;attempt++){
   await new Promise(resolve=>setTimeout(resolve,2500));
   if(activeSession!==session || document.visibilityState!=='visible')break;
   try{result=await api(`/shopify/orders/${id}/status?status=${encodeURIComponent(status)}`);apply(result);}catch(error){if(error.status!==409)throw error;}
  }
  return result;
 },
 async importHistory(range){
  if(historyBusy || countAuditBusy || dirty() || busy || (platformUi && !platformUi.canWrite()))return;
  const message=document.getElementById('historyImportMessage');if(!range){message.textContent='Escolhe um período de até 366 dias para importar.';return;}historyBusy=true;historyCancelled=false;const button=document.getElementById('importReportHistory'),activeSession=session;button.disabled=true;
  try{let result=await api('/shopify/history',{method:'POST',body:JSON.stringify({action:'start',start:range[0],end:range[1]})}),started=!result.busy;
   for(let attempt=0;attempt<100;attempt++){
    if(activeSession!==session || historyCancelled)return;message.textContent=result.busy?'A aguardar a sincronização Shopify…':`${result.checkedOrders} pedidos consultados · ${result.importedLines} linhas importadas.${result.partial?' A continuar…':' Importação concluída.'}`;
    document.getElementById('stopReportHistory').hidden=!result.partial;
    if(!result.partial && !result.busy){await refresh();await connections();return;}if(!result.busy && attempt%8===7)await refresh();await new Promise(resolve=>setTimeout(resolve,2500));if(historyCancelled)return;if(document.visibilityState!=='visible')break;
    result=await api('/shopify/history',{method:'POST',body:JSON.stringify(started?{action:'step'}:{action:'start',start:range[0],end:range[1]})});if(!result.busy)started=true;
   }message.textContent+=' Os próximos lotes continuam automaticamente.';
  }catch(error){message.textContent=error.message;await connections().catch(()=>{});}finally{historyBusy=false;button.disabled=false;}
 },
 async cancelHistory(){try{const result=await api('/shopify/history',{method:'POST',body:JSON.stringify({action:'cancel'})});if(result.busy){document.getElementById('historyImportMessage').textContent='Aguarda o lote atual e tenta parar novamente.';return;}historyCancelled=true;document.getElementById('historyImportMessage').textContent='Importação histórica parada. Os registos já importados foram preservados.';document.getElementById('stopReportHistory').hidden=true;}catch(error){document.getElementById('historyImportMessage').textContent=error.message;}},
 async verifyOrderCounts({restart=false,automatic=false}={}){
  if(countAuditBusy || historyBusy || dirty() || busy || (platformUi && !platformUi.canWrite()))return;
  if(automatic && countAuditAutoTried)return;
  const requestedSession=session;
  if(shopifyConnectionKnown===null){try{await connections();}catch(error){document.getElementById('orderAuditMessage').textContent='Não foi possível verificar a ligação Shopify: '+error.message;return;}}
  if(requestedSession!==session)return;
  if(!shopifyConnectionKnown){if(!automatic)document.getElementById('orderAuditMessage').textContent='Liga a Shopify para verificar os estados atuais dos pedidos.';return;}
  if(automatic && shopifyAuditInfo?.completedAt)return;
  countAuditAutoTried=true;countAuditBusy=true;const activeSession=session,button=document.getElementById('verifyOrderCounts'),message=document.getElementById('orderAuditMessage');button.disabled=true;
  try{
   for(let attempt=0;attempt<100;attempt++){
    if(activeSession!==session)return;
    if(dirty() || busy)throw new Error('A verificação foi interrompida para guardar as tuas alterações. Podes retomá-la depois.');
    const result=await api('/shopify/orders/reconcile',{method:'POST',body:JSON.stringify({restart})});
    if(activeSession!==session)return;
    if(result.busy){message.textContent='A aguardar a sincronização Shopify em curso…';}
    else{
     restart=false;shopifyAuditInfo={checked:result.checked,total:result.total,unavailable:result.unavailable,requiresAllOrders:result.requiresAllOrders,completedAt:result.partial?null:new Date().toISOString()};
     message.textContent=result.partial?`A verificar na Shopify: ${result.checked+result.unavailable} de ${result.total} pedidos. A contagem ainda está a ser atualizada.`:`Verificação concluída: ${result.checked} de ${result.total} pedidos consultados.${result.unavailable?' '+result.message:''}`;
     if(!result.partial || attempt%8===7)await refresh();
     if(!result.partial){await connections();return;}
    }
    await new Promise(resolve=>setTimeout(resolve,2500));
    if(document.visibilityState!=='visible')break;
   }
   message.textContent='Verificação em curso. Os próximos lotes continuam automaticamente; podes voltar a verificar a contagem.';
  }catch(error){message.textContent='Não foi possível concluir a verificação: '+error.message;}
  finally{countAuditBusy=false;button.disabled=false;}
 },
 async syncShopify(){await syncProvider('shopify');},
 async metrics(start,end,product){if(dirty() || busy)return null;const activeSession=session;const result=await api(`/metrics?${new URLSearchParams({start,end,product})}`);return activeSession===session && !dirty() && !busy ? result : null;}
};
window.addEventListener('beforeunload',event=>{if(dirty()){event.preventDefault();event.returnValue='';}});
document.getElementById('cloudRetry').onclick=()=>{failure=null;void flush();};
const entryForm=login.querySelector('form'),entryEmail=login.querySelector('#cloudEmail'),entryPassword=login.querySelector('#cloudPassword');
const reveal=login.querySelector('#entryReveal'),entrySignup=login.querySelector('#cloudSignup'),entryRecovery=login.querySelector('#cloudReset');
let registering=false,recovering=false,lastRecovery;
const backup=initRecoveryEntry(auth,entryMode,loginMessage,entryIcon,config.recoveryAvailable);
async function recoverAccess(email){
 const now=Date.now();
 if(lastRecovery?.email===email && now-lastRecovery.at<60000)return 'Já pediste uma ligação. Consulta a caixa de entrada ou aguarda um minuto antes de repetir.';
 try{await sendPasswordResetEmail(auth,email);}
 catch(error){
  // Do not expose whether the email is registered, even with enumeration protection off.
  if(error.code==='auth/invalid-email')throw new Error('Confirma o endereço de email.');
  if(error.code==='auth/too-many-requests')throw new Error('Aguarda alguns minutos antes de pedir uma nova ligação.');
  if(error.code!=='auth/user-not-found')throw new Error('Não foi possível enviar o email. Verifica a ligação e tenta novamente.');
 }
 lastRecovery={email,at:now};
 return 'Se este email estiver associado a uma conta, vais receber uma ligação para redefinir a palavra-passe. Verifica também a pasta de spam.';
}
function setEntryVisibility(visible){
 entryPassword.type=visible?'text':'password';
 reveal.setAttribute('aria-label',visible?'Ocultar palavra-passe':'Mostrar palavra-passe');
 reveal.innerHTML=entryIcon(visible?'hidden':'eye');
}
reveal.onclick=()=>setEntryVisibility(entryPassword.type==='password');
function entryMode(create,recovery=false){
 registering=create;
 recovering=recovery;
 entryPassword.disabled=recovery;
 entryPassword.parentElement.hidden=entryRecovery.parentElement.hidden=recovery;
 setEntryVisibility(false);
 entryPassword.value='';
 entryPassword.autocomplete=create?'new-password':'current-password';
 entryPassword.placeholder=create?'Pelo menos 8 caracteres':'A tua palavra-passe';
 login.querySelector('#entryTitle').textContent=recovery?'Recuperar acesso':create?'Cria a tua conta':'Entra no teu painel';
 login.querySelector('#entryHint').textContent=recovery?'Indica o email da tua conta para receberes uma ligação de recuperação.':create?'Indica o teu email e escolhe uma palavra-passe.':'Usa os dados da tua conta para continuar.';
 login.querySelector('.entry-submit span').textContent=recovery?'Enviar email de recuperação':create?'Criar conta':'Entrar';
 login.querySelector('.entry-signup span').textContent=recovery?'':create?'Já tens conta?':'Ainda não tens conta?';
 entrySignup.textContent=recovery?'Voltar à entrada':create?'Entrar':'Criar conta';
 entryRecovery.hidden=create;
 backup.show(recovery);
 loginMessage('');
}
entrySignup.onclick=()=>{entryMode(!registering && !recovering);entryEmail.focus();};
async function entryRequest(run){
 if(entryForm.hasAttribute('aria-busy'))return;
 loginMessage('');
 entryForm.setAttribute('aria-busy','true');
 const buttons=[entryRecovery,entrySignup,entryForm.querySelector('[type=submit]')];
 buttons.forEach(button=>button.disabled=true);
 entryPassword.readOnly=entryEmail.readOnly=true;
 try{await run();}
 catch(error){loginMessage(authMessage(error));}
 finally{
  entryForm.removeAttribute('aria-busy');
  buttons.forEach(button=>button.disabled=false);
  entryPassword.readOnly=entryEmail.readOnly=false;
 }
}
entryForm.onsubmit=event=>{
 event.preventDefault();
 void entryRequest(async()=>{
  const email=entryEmail.value.trim(),password=entryPassword.value;
  if(recovering){
   if(backup.active())return backup.run();
   try{loginMessage(await recoverAccess(email),true);}
   catch(error){loginMessage(error.message);}
   return;
  }
  if(!registering){await signInWithEmailAndPassword(auth,email,password);return;}
  const result=await createUserWithEmailAndPassword(auth,email,password);
  if(!config.emulators){
   await sendEmailVerification(result.user);
   await signOut(auth);
   entryMode(false);
   loginMessage('Conta criada. Confirma o teu email antes de entrar.');
  }
 });
};
entryRecovery.onclick=()=>{entryMode(false,true);entryEmail.focus();};
entryEmail.addEventListener('input',()=>{if(recovering)loginMessage('');});
document.getElementById('cloudLogout').onclick=async()=>{if(dirty() || busy){status('Aguarde a gravação dos dados antes de sair.');return;}await signOut(auth);location.reload();};
document.getElementById('cloudImport').onclick=()=>{
 if(groups.some(name=>desired[name].length)){status('A importação inicial só está disponível num negócio sem dados.');return;}
 if(!confirm('Importar os dados guardados neste navegador para a conta atual? Faça esta operação apenas com os dados do seu próprio negócio.'))return;
 const keys={fluxo:'lobo_fluxo_caixa_v2',vendas:'lobo_controle_vendas_v2',produtos:'lobo_produtos_v1',ads:'lobo_ad_spend_v1',operacional:'lobo_gastos_operacionais_v1'};
 try{for(const [name,key] of Object.entries(keys)){const records=JSON.parse(localStorage.getItem(key) || '[]');if(!Array.isArray(records))throw new Error('Formato inválido.');window.cloudBackend.save(name,records);}window.applyCloudState(desired);}
 catch{status('Não foi possível importar. Os dados originais continuam neste navegador.');}
};
async function importBackup(file){
 if(groups.some(name=>desired[name].length))throw new Error('Importe o backup numa conta sem dados, para preservar os registos que já guardou.');
 if(file.size>10*1024*1024)throw new Error('O backup excede 10 MB. É necessária uma migração assistida.');
 const backup=JSON.parse(await file.text());
 const records=backup.version===1?backup.records:backup.tipo==='painel-negocio-backup' && backup.versao===1?{fluxo:backup.fluxoData || [],vendas:backup.vendasData || [],produtos:backup.produtosData || [],ads:backup.adSpendData || [],operacional:backup.operacionaisData || []}:null;
 if(!records || groups.some(name=>!Array.isArray(records[name])))throw new Error('Formato de backup inválido.');
 const prepared=Object.fromEntries(groups.map(name=>[name,records[name].map(record=>{
  const result=clean(record);
  if(!/^[A-Za-z0-9_-]{1,180}$/.test(result.id || ''))throw new Error('O backup contém um identificador inválido.');
  if(result.foto && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(result.foto))throw new Error('Fotografia inválida no backup.');
  if(name==='produtos' && !result.locais){result.locais=[{id:(result.id+'__local').slice(0,180),local:result.local || '',quantidade:Number(result.estoque || 0)}];delete result.estoque;delete result.local;}
  if(result.locais && (!Array.isArray(result.locais) || result.locais.some(item=>!item || !/^[A-Za-z0-9_-]{1,180}$/.test(item.id || '') || typeof item.local!=='string' || !Number.isInteger(item.quantidade) || item.quantidade<0)))throw new Error('Locais de stock inválidos no backup.');
  validateRecord(name,result);
  return result;
 })]));
 if(groups.some(name=>new Set(prepared[name].map(record=>record.id)).size!==prepared[name].length))throw new Error('O backup contém registos repetidos.');
 if(!confirm('Importar este backup para a conta atual? Confirme que pertence ao seu negócio.'))return;
 prepared.produtos=restoreStock(prepared.produtos,prepared.vendas);
 for(const name of groups)window.cloudBackend.save(name,prepared[name]);window.applyCloudState(desired);
}
window.cloudBackend.importBackup=importBackup;
document.getElementById('cloudBackupFile').onchange=async event=>{const input=event.target,file=input.files[0];if(!file)return;try{await importBackup(file);}catch(error){status(error.message || 'Não foi possível ler o backup.');}finally{input.value='';}};
async function refresh(){
 if(!loaded || !user || dirty() || busy || failure)return;const started=mutation;
 try{const snapshot=await loadSnapshot();if(started!==mutation || dirty() || busy)return;if(snapshot && JSON.stringify(snapshot)!==JSON.stringify(baseline)){adopt(snapshot);window.applyCloudState(desired);}if(Date.now()-lastConnectionsCheck>300000){await connections();await platformUi?.reload();}}
 catch(error){status('Ligação interrompida: '+error.message);}
}
async function syncProvider(provider){
 const target=document.getElementById(provider+'ConnectionMessage');target.textContent='A sincronizar…';
 try{if(dirty() || busy)throw new Error('Aguarde a gravação dos dados antes de sincronizar.');const result=await api('/sync/'+provider,{method:'POST'});target.textContent=result.busy ? 'Já existe uma sincronização em curso.' : (result.partial?result.message:`${result.count} registo(s) consultado(s).`);await refresh();}
 catch(error){target.textContent=error.message+(error.diagnosticCode?' Código: '+error.diagnosticCode+'.':'');}
}
function setupIntegrations(){
 const panel=document.getElementById('cloudIntegrationsShopify');panel.innerHTML=`<h2>Shopify <span class="tag" id="shopifyStatusTag">Não ligada</span></h2><p class="cloud-help">Importe pedidos automaticamente e receba alterações da loja. Concluir regista o pedido inteiro como processado e pago na Shopify: usa esta ação depois de receber o pagamento. Não cobra o cartão do cliente. Cancelar não faz um reembolso automático.</p><div class="cloud-integration"><label for="cloudShop">Domínio da loja</label><br><input id="cloudShop" placeholder="nome.myshopify.com" autocomplete="off"><div class="cloud-actions"><button class="btn-primary" id="connectShopify">Ligar Shopify</button><button class="btn-ghost" id="syncShopify">Sincronizar agora</button><button class="btn-ghost" id="disconnectShopify">Desligar</button></div></div><div class="cloud-message" id="shopifyConnectionMessage" role="status"></div><p class="cloud-help sync-scope-help">Sincronizar agora procura alterações recentes. Para recuperar pedidos antigos ou completar informações em falta, escolhe o período em Relatórios.</p><button type="button" class="btn-ghost" id="shopifyHistoryShortcut">Consultar ou importar outro período</button>`;
 const meta=document.createElement('div');meta.className='panel';meta.innerHTML=`<h2>Meta Ads <span class="tag" id="metaStatusTag">Não ligado</span></h2><p class="cloud-help">Importe gastos diários por campanha. O nome da campanha deve corresponder ao produto; pode incluir uma data no fim. Campanhas sem correspondência ou com vários produtos entram no total geral. Gastos manuais já lançados não são eliminados; evite lançar manualmente o mesmo gasto importado.</p><div class="cloud-actions"><button class="btn-primary" id="connectMeta">Ligar Meta Ads</button><button class="btn-ghost" id="syncMeta">Sincronizar agora</button><button class="btn-ghost" id="disconnectMeta">Desligar</button></div><div class="cloud-integration" id="metaAccountControls" hidden><label for="metaAccount">Conta de anúncios</label><br><select id="metaAccount"></select><br><label for="metaRate">Taxa de câmbio para MZN (apenas se a conta usar outra moeda)</label><br><input id="metaRate" type="number" min="0" step="0.0001" placeholder="1 unidade da moeda = ... MZN"><p class="cloud-help" id="metaAccountHint"></p><div class="cloud-actions"><button class="btn-primary" id="chooseMetaAccount">Guardar conta e câmbio</button><button type="button" class="btn-ghost" id="retryMetaAccounts">Voltar a consultar contas</button></div></div><div class="cloud-message" id="metaConnectionMessage" role="status"></div>`;
 panel.after(meta);
 document.getElementById('shopifyHistoryShortcut').onclick=()=>{document.getElementById('accountDialog').close();window.navigateOrders();window.switchVendasView('relatorios');document.getElementById('importReportHistory').focus();document.getElementById('importReportHistory').scrollIntoView({block:'center'});};
 for(const provider of ['shopify','meta']){
  const cap=provider==='shopify' ? 'Shopify' : 'Meta';
  document.getElementById('connect'+cap).onclick=async()=>{try{if(dirty())throw new Error('Aguarde a gravação dos dados.');const result=await api('/oauth/'+provider,{method:'POST',body:JSON.stringify(provider==='shopify' ? {shop:document.getElementById('cloudShop').value,allOrders:shopifyAuditInfo?.requiresAllOrders===true} : {})});location.assign(result.url);}catch(error){document.getElementById(provider+'ConnectionMessage').textContent=error.message;}};
  document.getElementById('sync'+cap).onclick=()=>syncProvider(provider);
  document.getElementById('disconnect'+cap).onclick=async()=>{if(!confirm('Desligar a integração? Os dados já importados serão mantidos.'))return;try{await api('/connections/'+provider,{method:'DELETE'});await connections();}catch(error){document.getElementById(provider+'ConnectionMessage').textContent=error.message;}};
 }
 document.getElementById('retryMetaAccounts').onclick=async()=>{const button=document.getElementById('retryMetaAccounts');button.disabled=true;metaAccountsLoaded=false;try{await connections();}catch(error){document.getElementById('metaConnectionMessage').textContent=error.message+(error.diagnosticCode?' Código: '+error.diagnosticCode+'.':'');}finally{button.disabled=false;}};
 const markMetaEditing=()=>{metaRateEditing=true;document.getElementById('syncMeta').disabled=true;document.getElementById('metaAccountHint').textContent='Guarda a conta e o câmbio antes de sincronizar estas alterações.';};
 document.getElementById('metaRate').oninput=markMetaEditing;document.getElementById('metaAccount').onchange=markMetaEditing;
 document.getElementById('chooseMetaAccount').onclick=async()=>{const button=document.getElementById('chooseMetaAccount'),message=document.getElementById('metaConnectionMessage');button.disabled=true;message.textContent='A guardar a conta e a taxa de câmbio…';try{const result=await api('/meta/account',{method:'POST',body:JSON.stringify({accountId:document.getElementById('metaAccount').value,conversionRate:Number(document.getElementById('metaRate').value)})});metaRateEditing=false;await connections();await refresh();message.textContent=(result.partial?'Taxa guardada. A importação continua automaticamente.':'Conta e taxa de câmbio guardadas.');}catch(error){message.textContent=error.message+(error.diagnosticCode?' Código: '+error.diagnosticCode+'.':'');}finally{button.disabled=false;}};
}
let metaAccountsLoaded=false,metaRateEditing=false,shopifyConnectionKnown=null;
async function connections(){
 const result=await api('/connections');lastConnectionsCheck=Date.now();shopifyConnectionKnown=Boolean(result.shopify.connected);shopifyAuditInfo=result.shopify.statusAudit;if(result.shopify.historyReadRequired)shopifyAuditInfo={...(shopifyAuditInfo || {}),requiresAllOrders:true};
 const historical=result.shopify.historyImport;if(historical && !historyBusy){document.getElementById('historyImportMessage').textContent=`Importação ${historical.start} a ${historical.end}: ${historical.checkedOrders} pedidos consultados, ${historical.importedLines} linhas.${historical.completedAt?' Concluída.':' Em curso.'}`;document.getElementById('stopReportHistory').hidden=Boolean(historical.completedAt);}
 const auditMessage=document.getElementById('orderAuditMessage');if(auditMessage && !countAuditBusy && result.shopify.connected){auditMessage.textContent=result.shopify.statusAudit&&!result.shopify.statusAudit.completedAt?'A contagem dos pedidos está a ser verificada na Shopify.':result.shopify.importPending?'A importação Shopify ainda está em curso. O total anual pode estar incompleto.':result.shopify.statusAudit?.completedAt?`Última verificação: ${result.shopify.statusAudit.checked} de ${result.shopify.statusAudit.total} pedidos consultados.${result.shopify.statusAudit.unavailable?(result.shopify.statusAudit.requiresAllOrders?' Reautoriza a Shopify em Integrações para verificar pedidos com mais de 60 dias.':' Alguns pedidos não estão disponíveis na Shopify; os dados do painel foram preservados.'):''}`:'';}
 for(const provider of ['shopify','meta']){const connection=result[provider],cap=provider==='shopify'?'Shopify':'Meta';
 document.getElementById(provider==='shopify'?'shopifyStatusTag':'metaStatusTag').textContent=connection.connected ? 'Ligada'+(connection.lastSync ? ' · '+new Date(connection.lastSync).toLocaleString('pt-MZ',{timeZone:'Africa/Maputo'}) : '') : 'Não ligada';
 document.getElementById('connect'+cap).disabled=!connection.configured;
 document.getElementById('connect'+cap).textContent=connection.connected?'Reautorizar':provider==='shopify'?'Ligar Shopify':'Ligar Meta Ads';
 if(provider==='shopify' && connection.shop && !document.getElementById('cloudShop').value)document.getElementById('cloudShop').value=connection.shop;
 document.getElementById('sync'+cap).disabled=!connection.connected || (provider==='meta' && (!connection.accountId || metaRateEditing));
 document.getElementById('disconnect'+cap).hidden=!connection.connected;
 document.getElementById(provider+'ConnectionMessage').textContent=!connection.configured ? 'A integração precisa de configuração pelo administrador antes de poder ser ligada.' : connection.lastError || connection.catalogLastError || (connection.unmatchedCampaigns?.some(name=>provider!=='meta' || !metaProductResolver(desired.produtos || [])(name)) ? 'Campanhas sem produto: '+connection.unmatchedCampaigns.filter(name=>provider!=='meta' || !metaProductResolver(desired.produtos || [])(name)).join(', ') : '');
 }
 if(result.meta.connected && !metaAccountsLoaded){
  const retry=document.getElementById('retryMetaAccounts'),choose=document.getElementById('chooseMetaAccount'),select=document.getElementById('metaAccount'),message=document.getElementById('metaConnectionMessage');retry.disabled=true;choose.disabled=true;
  try{const response=await api('/meta/accounts');select.replaceChildren(...response.accounts.map(account=>{const option=document.createElement('option');option.value=account.id;option.textContent=`${account.name || account.id} (${account.currency})`;return option;}));select.value=result.meta.accountId || select.options[0]?.value || '';if(!select.value && select.options.length)select.selectedIndex=0;metaAccountsLoaded=true;choose.disabled=!select.value;if(!response.accounts.length)message.textContent='A ligação Meta está guardada, mas o teu perfil não devolveu contas de anúncios. Confirma o acesso à conta no Gestor de Negócios e volta a consultar.';}
  catch(error){select.replaceChildren();message.textContent=error.message+(error.diagnosticCode?' Código: '+error.diagnosticCode+'.':'');}
  finally{retry.disabled=false;}
 }
 if(!result.meta.connected){metaAccountsLoaded=false;metaRateEditing=false;document.getElementById('metaRate').value='';}
 if(result.meta.connected && !metaRateEditing)document.getElementById('metaRate').value=result.meta.conversionRate ?? '';
 document.getElementById('metaAccountHint').textContent=metaRateEditing?'Guarda a conta e o câmbio antes de sincronizar estas alterações.':result.meta.accountId?'Conta confirmada. Para alterar o câmbio, guarda o novo valor antes de sincronizar.':'Falta confirmar a conta e a taxa de câmbio. Toca em Guardar conta e câmbio para começar a importar.';
 document.getElementById('metaAccountControls').hidden=!result.meta.connected;window.updateConnectionSummary?.();
}
async function recoverClosure(current){
 const closureSession=session;
 const message=document.getElementById('sessionLoadMessage'),retry=document.getElementById('sessionLoadRetry');retry.hidden=false;retry.textContent='Continuar eliminação';retry.onclick=()=>void recoverClosure(current);retry.disabled=true;
 try{let result;for(let attempt=0;attempt<40;attempt++){if(closureSession!==session || current.uid!==auth.currentUser?.uid)return;result=await api('/account/closure',{method:'POST',body:JSON.stringify({action:'step'})});if(result.done)break;message.textContent='A eliminar os dados… '+(result.deleted || 0)+' registos removidos.';await new Promise(resolve=>setTimeout(resolve,1500));}
  if(closureSession!==session)return;
  if(result?.done){message.textContent='Os dados do negócio foram removidos. Confirma a palavra-passe para terminar a eliminação do login.';let form=document.getElementById('finishClosureForm');if(!form){form=document.createElement('form');form.id='finishClosureForm';form.innerHTML='<label for="finishClosurePassword">Palavra-passe</label><input type="password" id="finishClosurePassword" autocomplete="current-password" required><button class="btn-primary" type="submit">Eliminar também o login</button>';sessionNotice.append(form);form.onsubmit=async event=>{event.preventDefault();try{await reauthenticateWithCredential(auth.currentUser,EmailAuthProvider.credential(auth.currentUser.email,document.getElementById('finishClosurePassword').value));await deleteUser(auth.currentUser);form.remove();}catch(error){message.textContent=authMessage(error);}};}retry.hidden=true;}
 }catch(error){message.textContent=error.message;}finally{retry.disabled=false;}
}
async function loadSession(current){
 startup.remove();
 clearRecovery();
 profile.reset();
 const changedOwner=user?.uid!==current?.uid;
 const activeSession=++session;if(changedOwner && loaded){window.resetBusinessWorkspace?.();metaAccountsLoaded=false;metaRateEditing=false;}user=current;
 entryPassword.value='';setEntryVisibility(false);stateTag=null;shopifyConnectionKnown=null;shopifyAuditInfo=null;countAuditAutoTried=false;
 document.getElementById('finishClosureForm')?.remove();
 if(!current){platformUi?.reset();sessionNotice.hidden=true;entryMode(false);document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());login.hidden=false;wrap.hidden=true;baseline={};desired={};failure=null;return;}
 wrap.hidden=true;login.hidden=true;sessionNotice.hidden=false;document.getElementById('sessionLoadMessage').textContent='A carregar os dados do negócio…';document.getElementById('sessionLoadRetry').hidden=true;
 try{
  const account=await api('/account');if(activeSession!==session)return;
  if(account.accountStatus){document.getElementById('sessionLoadMessage').textContent='A conta está em encerramento.';await recoverClosure(current);return;}
  document.getElementById('sessionLoadRetry').textContent='Tentar novamente';document.getElementById('sessionLoadRetry').onclick=()=>void loadSession(auth.currentUser);
  const snapshot=await loadSnapshot();if(activeSession!==session)return;if(!snapshot)throw new Error('Não foi possível obter o estado inicial.');adopt(snapshot);
  if(!loaded){await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/assets/dashboard.js?v='+(document.querySelector('meta[name="painel-build"]')?.content || '');script.onload=resolve;script.onerror=reject;document.body.append(script);});setupIntegrations();initExperience();initImportGuide(api);platformUi=initBusinessTools({request:api,refresh,exportSnapshot:async()=>{if(dirty() || busy)throw new Error('Aguarda a gravação antes de exportar.');const value=await loadSnapshot() || clone(baseline);return Object.fromEntries(groups.map(name=>[name,value[name].map(clean)]));},authenticate:async password=>reauthenticateWithCredential(auth.currentUser,EmailAuthProvider.credential(auth.currentUser.email,password)),deleteLogin:async password=>{try{await deleteUser(auth.currentUser);}catch(error){if(error.code!=='auth/requires-recent-login')throw error;await reauthenticateWithCredential(auth.currentUser,EmailAuthProvider.credential(auth.currentUser.email,password));await deleteUser(auth.currentUser);}}});loaded=true;}
  else window.applyCloudState(desired);
  if(activeSession!==session)return;
  platformUi?.apply(account);
  void profile.load(account);
  document.getElementById('cloudIdentity').textContent=current.email+(config.emulators?' · Desenvolvimento local':'');
  sessionNotice.hidden=true;loginMessage('');login.hidden=true;wrap.hidden=false;status(dirty() || busy?'A guardar…':'Dados guardados');
  try{await connections();}catch{document.getElementById('shopifyConnectionMessage').textContent='Não foi possível atualizar o estado das integrações. Tenta novamente no menu de utilizador.';}
 }catch(error){if(activeSession!==session)return;wrap.hidden=true;login.hidden=true;sessionNotice.hidden=false;document.getElementById('sessionLoadMessage').textContent=error.status===401?'A sessão expirou. Entra novamente na tua conta.':[403,422,429,503].includes(error.status)?error.message:'A tua sessão foi reconhecida, mas não foi possível carregar os dados do negócio. Tenta novamente.';if(/^[A-Z_]{1,50}$/.test(error.diagnosticCode || ''))document.getElementById('sessionLoadMessage').textContent+=' Código: '+error.diagnosticCode+'.';document.getElementById('sessionLoadRetry').hidden=false;}
}
onAuthStateChanged(auth,current=>void loadSession(current));
setInterval(()=>{if(document.visibilityState==='visible')void refresh();},60000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refresh();});

if('serviceWorker' in navigator){const register=()=>navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{});if(document.readyState==='complete')void register();else window.addEventListener('load',register,{once:true});}

}
