import {symbol} from './brand.mjs';
const el=id=>document.getElementById(id);
const notes={
 stores:['Lojas','Negócios e acessos','M4 9h16M5 10v10h14V10M3 9l2-6h14l2 6M9 20v-6h6v6'],
 sales:['Recebimentos','Vendas de acesso','M3 4v16h18M8 15v-5m5 5V5m5 10V8'],
 offers:['Promoções','Promoções e cupões','M3 3h9l9 9-9 9-9-9zM8 8h.1'],
 design:['Aparência','Tema do painel','M3 4h18v16H3zM3 9h18M9 9v11'],
 connections:['Domínio e ligações','Domínio e integrações','M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2'],
 log:['Histórico','Histórico da equipa','M3 5v5h5M3 10a9 9 0 1 1 1 7m8-10v5l4 2']
};
const formatMT=n=>n.toLocaleString('pt-PT',{minimumFractionDigits:2,maximumFractionDigits:2})+' MT';
const maputo=value=>new Date(Date.parse(value)+7200000).toISOString().slice(0,10);
const button=(name,text)=>{const item=document.createElement(name);item.textContent=text;return item;};
const post=(request,url,body)=>request(url,{method:'POST',body:JSON.stringify(body)});

export function initConsole({request,tools}){
 const host=el('admin'),shops=host.querySelector('.staff-body'),audit=shops.querySelector('details');
 shops.dataset.view='stores';
 const nav=document.createElement('nav');
 nav.className='ops-tabs';
 nav.setAttribute('aria-label','Secções da administração');
 for(const [key,[label,,path]] of Object.entries(notes)){
  const tab=button('button',label);
  tab.dataset.tab=key;
  tab.insertAdjacentHTML('afterbegin','<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>');
  tab.onclick=()=>select(key);
  nav.append(tab);
 }
 host.prepend(nav);
 host.insertAdjacentHTML('beforeend',`
 <section data-view="sales" hidden>
  <div class="ops-heading"><p>Recebimentos de acesso confirmados pela equipa, em MT. As encomendas dos clientes ficam nas respectivas lojas.</p>
    <label>Mês de registo<input id="revenueMonth" type="month"></label></div>
  <div class="staff-stats">
   <div>Recebido no mês<strong id="opsGross">—</strong></div>
   <div>Pagamentos<strong id="opsCount">—</strong></div>
   <div>Lojas que pagaram<strong id="opsPayers">—</strong></div>
  </div>
  <p class="muted">Valores após descontos, antes de comissões e impostos. Guarda os comprovativos em separado. Quando uma loja elimina a conta, os seus movimentos saem deste histórico. Confere o saldo junto do meio de pagamento.</p>
  <div class="ops-box"><h2>Movimentos do mês</h2><div id="payments"></div><button id="nextPayments" hidden>Carregar mais registos</button></div>
 </section>
 <section data-view="offers" hidden>
  <p>Cria um código para partilhar com as lojas. Cada loja pode usá-lo uma vez. Aplica o desconto em Lojas → Gerir acesso quando confirmares o pagamento.</p>
  <form class="ops-box" id="offerForm">
   <h2>Novo cupão</h2>
   <div class="ops-fields">
    <label>Código<input id="offerCode" placeholder="Ex. ESTREIA" required maxlength="25" pattern="[A-Za-z0-9\\-]{3,25}"></label>
    <label>Desconto (%)<input id="offerPercent" type="number" required min="1" max="90" step="1" placeholder="10"></label>
    <label>Máximo de lojas<input id="offerLimit" required type="number" min="1" max="100000" step="1" placeholder="20"></label>
    <label>Último dia em Maputo<input id="offerExpiry" type="date" required></label>
   </div>
   <button class="btn-primary">Criar cupão</button>
  </form>
  <div class="ops-box"><h2>Os teus cupões</h2><div id="offerList"></div><button id="moreOffers" hidden>Ver mais cupões</button></div>
 </section>
 <section data-view="design" hidden>
  <p>Escolhe as cores e o símbolo que aparecem no painel de todas as lojas após a próxima entrada. Cada utilizador mantém a escolha entre modo claro e escuro.</p>
  <div class="design-grid">
   <form id="appearance" class="ops-box"><h2>Identidade visual</h2>
    <label>Paleta<select id="palette"><option value="jade">Jade e menta</option><option value="ocean">Azul oceano</option><option value="plum">Ameixa e lilás</option></select></label>
    <label>Símbolo<select id="mark"><option value="parcel">Encomenda</option><option value="bag">Saco de compras</option><option value="bars">Gráfico</option></select></label>
    <button class="btn-primary" disabled>Publicar nas lojas</button>
   </form>
   <div class="brand-preview"><small>Pré-visualização</small>
    <div><i id="brandIcon"></i>Painel do Negócio</div><strong>Visão geral</strong><span>Novo pedido</span>
   </div>
  </div>
 </section>
 <section data-view="connections" hidden>
  <div class="ops-box"><h2>Endereço do painel</h2><p id="baseAddress"></p><p id="domainStatus"></p>
   <p>Para mudar o domínio, confirma o DNS e o certificado na Cloudflare. Actualiza também o endereço do servidor e as ligações autorizadas nos dois serviços.</p>
   <a href="https://dash.cloudflare.com/" target="_blank" rel="noopener noreferrer">Abrir Cloudflare ↗</a>
  </div>
  <div class="ops-box"><h2>Configuração do servidor</h2><div id="appServices"></div>
   <p>Para confirmar a ligação de uma loja específica, abre Lojas e escolhe Ver integrações.</p></div>
  <div class="ops-box"><h2>Endereços das integrações</h2><div id="endpoints"></div></div>
 </section>
 <dialog id="pauseShop" aria-labelledby="pauseTitle">
  <form><h2 id="pauseTitle"></h2><p id="pauseInfo"></p>
   <label>Motivo para o histórico<input id="pauseReason" minlength="3" maxlength="180" required></label>
   <p role="status" id="pauseError"></p><div class="cloud-actions"><button id="performPause" class="btn-primary"></button><button id="exitPause" type="button">Cancelar</button></div>
  </form>
 </dialog>
 <p id="opsFeedback" role="status"></p>`);
 let session=0,serial=0,shopsById=new Map(),payments=[],afterPayments,afterOffers,designVersion=0,selected;
 const feedback=el('opsFeedback');
 function select(view){
  serial++;
  for(const tab of nav.children)tab.setAttribute('aria-pressed',String(tab.dataset.tab===view));
  for(const panel of host.querySelectorAll('[data-view]'))panel.hidden=panel.dataset.view!==view;
  feedback.textContent='';
  el('heading').textContent=notes[view][1];
  if(view==='log'){
   // Keep the existing audit viewer in one place, including its pagination.
   shops.hidden=false;
   shops.classList.add('audit-only');
   audit.open=true;
   el('loadPlatformAudit').click();
  }else shops.classList.remove('audit-only');
  if(view==='offers')void loadOffers();
  if(view==='sales')void loadReceipts();
  if(view==='design')void loadDesign();
  if(!host.hidden)window.scrollTo({top:0,behavior:'instant'});
 }
 const valid=id=>id===serial && !host.hidden;
 function record(container,title,caption,extra){
  const line=document.createElement('div'),copy=document.createElement('div');
  line.className='ops-row';
  copy.append(button('strong',title),button('small',caption));
  line.append(copy);
  if(extra)line.append(extra);
  container.append(line);
 }
 host.addEventListener('business-list',({detail})=>{
  shopsById=new Map(detail.rows.map(r=>[r.uid,r.businessName || r.email || r.uid]));
 });
 host.addEventListener('platform-health',({detail:info})=>{
  const base=info.baseUrl || '';
  el('baseAddress').textContent=base || 'Endereço do servidor por definir';
  el('domainStatus').textContent=base===location.origin?'Este é o endereço configurado no servidor.':'O endereço aberto difere do configurado. Confirma as ligações antes de divulgar o domínio.';
  const list=el('appServices');
  list.replaceChildren();
  for(const [label,ready] of [['Firebase',info.firebaseConfigured],['Shopify',info.shopifyConfigured],['Meta Ads',info.metaConfigured],['Email de apoio',info.supportConfigured],['Documentos legais',info.legalApproved]]){
   record(list,label,ready?'Configuração presente':'Falta configurar ou validar',button('b',ready?'Configurado':'Pendente'));
  }
  const endpoints=el('endpoints');
  endpoints.replaceChildren();
  if(base)for(const [title,path] of [['Regresso Shopify','/oauth/shopify/callback'],['Notificações Shopify','/webhooks/shopify'],['Regresso Meta Ads','/oauth/meta/callback']]){
   const copy=button('button','Copiar');
   copy.onclick=async()=>{try{await navigator.clipboard.writeText(base+path);copy.textContent='Copiado';}catch{feedback.textContent='Selecciona o endereço e copia-o manualmente.';}};
   record(endpoints,title,base+path,copy);
  }
 });
 host.addEventListener('change-access',({detail:row})=>{
  selected=row;
  el('pauseTitle').textContent=(row.paused?'Reabrir':'Suspender')+' · '+shopsById.get(row.uid);
  el('pauseInfo').textContent=row.paused?'Retira a suspensão. A validade e as condições do plano continuam a aplicar-se.':'A loja poderá consultar e exportar os dados. As alterações e a sincronização ficam suspensas, mesmo em modo piloto.';
  el('performPause').textContent=row.paused?'Reabrir acesso':'Suspender acesso';
  el('pauseReason').value=el('pauseError').textContent='';
  el('pauseShop').showModal();
 });
 el('exitPause').onclick=()=>el('pauseShop').close();
 el('pauseShop').querySelector('form').onsubmit=async event=>{
  event.preventDefault();
  const target=selected,id=session;
  el('performPause').disabled=true;
  try{
   await post(request,'/admin/businesses/'+encodeURIComponent(target.uid)+'/pause',{paused:!target.paused,reason:el('pauseReason').value,revision:target.access.revision});
   if(id!==session)return;
   el('pauseShop').close();
   el('subscriptionForm').hidden=true;
   el('platformAdminMessage').textContent=target.paused?'Suspensão retirada.':'Acesso suspenso. A loja pode consultar os dados.';
   await tools.refresh();
  }catch(e){if(id===session)el('pauseError').textContent=e.message;}
  finally{el('performPause').disabled=false;}
 };
 function renderSales(){
  const month=el('revenueMonth').value;
  const shown=payments.filter(item=>maputo(item.at).startsWith(month)).sort((a,b)=>b.at.localeCompare(a.at));
  const list=el('payments');list.replaceChildren();
  const methods={paypal:'PayPal',mpesa:'M-Pesa',emola:'e-Mola',bank:'Transferência'};
  for(const item of shown){
   record(list,shopsById.get(item.uid) || item.uid,[maputo(item.at),methods[item.method] || item.method,item.coupon].filter(Boolean).join(' · '),button('strong',formatMT(item.amount)));
  }
  if(!shown.length)list.textContent='Sem pagamentos registados neste mês nos dados carregados.';
  el('opsGross').textContent=formatMT(shown.reduce((a,p)=>a+Math.round(p.amount*100),0)/100);
  el('opsCount').textContent=shown.length;
  el('opsPayers').textContent=new Set(shown.map(item=>item.uid)).size;
  el('nextPayments').hidden=!afterPayments;
  feedback.textContent=afterPayments?'Totais parciais. Carrega os registos seguintes para incluir todo o histórico.':'';
 }
 async function loadReceipts(more=false){
  const id=serial;
  el('nextPayments').disabled=true;
  if(!more){payments=[];afterPayments=null;renderSales();}
  try{
   const data=await request('/admin/receipts'+(more?'?after='+encodeURIComponent(afterPayments):''));
   if(!valid(id))return;
   payments.push(...data.receipts);afterPayments=data.after;renderSales();
  }catch(e){if(valid(id))feedback.textContent=e.message;}
  finally{el('nextPayments').disabled=false;}
 }
 el('revenueMonth').onchange=renderSales;
 el('nextPayments').onclick=()=>loadReceipts(true);
 async function loadOffers(more=false){
  const id=serial,list=el('offerList');
  el('moreOffers').disabled=true;
  if(!more)list.replaceChildren();
  try{
   const response=await request('/admin/promotions'+(more?'?after='+encodeURIComponent(afterOffers):''));
   if(!valid(id))return;
   afterOffers=response.after;
   el('moreOffers').hidden=!afterOffers;
   for(const offer of response.offers){
    const toggle=button('button',offer.enabled?'Pausar':'Reactivar');
    const state=offer.used>=offer.limit?'Esgotado':Date.parse(offer.expiresAt)<Date.now()?'Expirado':offer.enabled?'Activo':'Em pausa';
    toggle.disabled=['Esgotado','Expirado'].includes(state);
    toggle.onclick=async()=>{
     toggle.disabled=true;
     try{
      await post(request,'/admin/promotions/'+offer.code+'/state',{enabled:!offer.enabled,revision:offer.revision});
      if(valid(id)){feedback.textContent='Cupão actualizado.';await loadOffers();}
     }catch(e){if(valid(id))feedback.textContent=e.message;}
     finally{toggle.disabled=false;}
    };
    record(list,offer.code+' · '+offer.percent+'%',state+' · '+offer.used+' de '+offer.limit+' lojas · até '+maputo(offer.expiresAt),toggle);
   }
   if(!list.children.length)list.textContent='Ainda não criaste nenhum cupão.';
  }catch(e){if(valid(id))feedback.textContent=e.message;}
  finally{el('moreOffers').disabled=false;}
 }
 el('moreOffers').onclick=()=>loadOffers(true);
 el('offerForm').onsubmit=async event=>{
  event.preventDefault();
  const id=serial,submit=el('offerForm').querySelector('button');
  submit.disabled=true;
  try{
   const body={code:el('offerCode').value.toUpperCase(),expiresOn:el('offerExpiry').value,percent:Number(el('offerPercent').value),limit:Number(el('offerLimit').value)};
   await post(request,'/admin/promotions',body);
   if(!valid(id))return;
   el('offerForm').reset();feedback.textContent='Cupão criado. Já podes partilhar o código.';
   await loadOffers();
  }catch(e){if(valid(id))feedback.textContent=e.message;}
  finally{submit.disabled=false;}
 };
 function preview(){
  const preview=host.querySelector('.brand-preview');
  preview.dataset.palette=el('palette').value;
  el('brandIcon').innerHTML=symbol(el('mark').value);
 }
 el('appearance').onchange=preview;
 // Evita perder a escolha do utilizador se a leitura do tema for lenta.
 function lockDesign(busy){
  for(const field of el('appearance').elements)field.disabled=busy;
  el('appearance').setAttribute('aria-busy',String(busy));
 }
 async function loadDesign(){
  const id=serial;
  lockDesign(true);
  feedback.textContent='A carregar o tema…';
  try{
   const result=await request('/account/appearance');
   if(!valid(id))return;
   el('palette').value=result.palette;el('mark').value=result.mark;
   designVersion=result.revision;
   preview();
   feedback.textContent='';
   lockDesign(false);
  }catch(e){if(valid(id))feedback.textContent=e.message;}
 }
 el('appearance').onsubmit=async event=>{
  event.preventDefault();
  if(el('palette').disabled)return;
  const id=serial;
  lockDesign(true);
  try{
   const result=await post(request,'/admin/appearance',{palette:el('palette').value,mark:el('mark').value,revision:designVersion});
   if(!valid(id))return;
   designVersion=result.revision;
   feedback.textContent='Tema publicado. Volta a entrar na loja para ver as alterações.';
  }catch(e){if(valid(id))feedback.textContent=e.message;}
  finally{if(valid(id))lockDesign(false);}
 };
 function reset(){
  session++;selected=null;payments=[];shopsById.clear();
  for(const id of ['pauseShop','appearance','offerForm']){const node=el(id);if(node.close){node.close();node.querySelector('form').reset();}else node.reset();}
  for(const id of ['opsFeedback','offerList','payments','opsGross','opsCount','opsPayers','appServices','endpoints','domainStatus','baseAddress','pauseTitle','pauseInfo','pauseError'])el(id).replaceChildren();
  el('revenueMonth').value=maputo(new Date().toISOString()).slice(0,7);
  el('offerExpiry').min=maputo(new Date().toISOString());
  select('stores');
 }
 reset();
 return {reset};
}
