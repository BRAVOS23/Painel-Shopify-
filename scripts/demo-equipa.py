from pathlib import Path

s=Path('public/equipa/index.html').read_text()
styles=Path('public/equipa/estilo.css').read_text()
styles=styles[styles.index('*{box-sizing'):]+'\n.demo{background:#fff3cb;text-align:center;padding:14px;font-size:14px}.demo button{margin:6px} .demo b{background:none;font-size:14px} .bar span{font-size:14px}'
s=s.replace('<link rel="stylesheet" href="/equipa/estilo.css">', '<style>'+styles+'</style>')
s=s.replace('<script type="module" src="/assets/team.js"></script>',"""<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">""")
s=s.replace('href="/" class="brand"', 'class="brand"').replace('<title>Área','<title>Demonstração · Área')
s=s[:s.index(' <main>')]+""" <aside class="demo"><strong>Demonstração offline</strong> · Lojas fictícias. Sem cobranças. Reabre o ficheiro para repor os exemplos.
 <br><button id="owner">Sou o administrador</button><button id="agent">Sou do apoio técnico</button></aside><main>
 """+s[s.index('  <section id="team"'):]
s=s.replace('id="team" hidden','id="team"').replace('Pede ao cliente o UID que aparece no Perfil.', 'Para experimentar usa o código loja01 ou loja02. Na aplicação, pede o código indicado no Perfil do cliente.')
s=s.replace('<button hidden id="signOut">Sair</button>','')
def inline_module(name):
    return '\n'.join(line for line in Path('web/'+name+'.mjs').read_text().splitlines() if not line.startswith('import ')).replace('export function','function').replace('export const','const')+'\n'

script=inline_module('design')+inline_module('brand').split('const originalLabels=')[0]
script+=inline_module('theme-editor')+inline_module('console')
script+=Path('web/staff-tools.mjs').read_text().replace('export function','function').replace('crypto.randomUUID()',"'demo'")
script+="""
const plans=[{id:'pilot',name:'Piloto'},{id:'standard',name:'Essencial'},{id:'business',name:'Profissional'}];
const names=['Casa Matola','Mercado do Índico','Bazar da Beira','Loja Nampula'];
const suffix=['matola','indico','beira','nampula'];
const now=Date.now();
const rows=names.map((businessName,i)=>({
 uid:'loja0'+(i+1),businessName,usage:{counts:{fluxo:0,vendas:i*45,produtos:8,ads:2,operacional:0}},email:suffix[i]+'@example.test',activationRequestStatus:i===0?'pending':'resolved',
 access:{planId:['pilot','business','standard','standard'][i],status:['pending','active','expired','trial'][i],
 expiresAt:i?new Date(now+[0,30,-2,7][i]*86400000).toISOString():null,revision:0}
}));
const events=[],receipts=new Set(),offers=[],redemptions=new Set();
let design={palette:'jade',mark:'parcel',revision:0};
let admin=true;
async function request(path,options={}){
 const input=JSON.parse(options.body || '{}');
 if(path==='/admin/health')return {mode:'commercial',baseUrl:'https://painel.example',firebaseConfigured:true,legalApproved:false};
 if(path==='/account/appearance')return design;
 if(path==='/admin/appearance'){
  const previous=design;
  design=checkedDesign({...input,revision:design.revision+1});
  events.unshift({at:new Date().toISOString(),action:'appearance.changed',actorId:'gestao',previous,next:design});
  return design;
 }
 if(path==='/admin/receipts')return {receipts:events.filter(e=>e.action==='subscription.changed' && e.next.status==='active' && e.next.amount>0 && e.next.method!=='manual').map(e=>({...e.next,uid:e.targetUid,at:e.at}))};
 if(path==='/admin/promotions'){
  if(!options.body)return {offers};
  if(offers.some(o=>o.code===input.code))throw new Error('Já existe esse cupão.');
  const offer={...input,used:0,enabled:true,revision:1,expiresAt:new Date(input.expiresOn+'T23:59:59+02:00').toISOString()};
  offers.push(offer);
  events.unshift({at:new Date().toISOString(),action:'promotion.created',actorId:'gestao',next:offer});
  return offer;
 }
 if(path.endsWith('/state')){
  const offer=offers.find(o=>o.code===path.split('/')[3]);
  offer.enabled=input.enabled;offer.revision++;
  return offer;
 }
 if(path==='/admin/businesses')return {businesses:rows};
 if(path==='/admin/audit')return {events};
 const row=rows.find(item=>item.uid===path.split('/')[3]);
 if(!row)throw new Error('Código fictício não encontrado. Usa loja01, loja02, loja03 ou loja04.');
 const event={at:new Date().toISOString(),actorId:admin?'Administração':'Apoio',targetUid:row.uid};
 if(path.endsWith('/pause')){
  if(input.paused)row.previous=row.access.status;
  row.paused=input.paused;
  row.access.status=input.paused?'suspended':row.previous || 'pending';
  events.unshift({...event,action:input.paused?'access.paused':'access.resumed',reason:input.reason});
  return {ok:true};
 }
 if(path.endsWith('/health')){
  events.unshift({...event,action:'integrations.checked'});
  return {shopify:{connected:true,lastSync:new Date(now-900000).toISOString()},meta:{connected:row.uid!=='loja01',failed:row.uid==='loja02'}};
 }
 if(path.endsWith('/subscription') && admin){
  const body=JSON.parse(options.body),expiresAt=body.expiresOn?body.expiresOn+'T23:59:59+02:00':null;
  if(body.status!=='suspended' && (!expiresAt || Date.parse(expiresAt)<=Date.now()))throw new Error('Indica uma validade futura.');
  if(body.method==='paypal'){
   body.reference=body.reference.toUpperCase();
   if(body.status!=='active' || !/^[A-Z0-9]{17}([A-Z0-9]{2})?$/.test(body.reference) || !(body.amount>0))throw new Error('Selecciona Activo, indica um valor positivo e usa um ID fictício de 17 ou 19 caracteres, por exemplo TESTE000000000001.');
   if(receipts.has(body.reference))throw new Error('Esta referência de exemplo já foi usada.');
   receipts.add(body.reference);
  }
  if(body.coupon){
   const offer=offers.find(o=>o.code===body.coupon);
   const key=row.uid+':'+body.coupon;
   if(!offer?.enabled || offer.used>=offer.limit || Date.parse(offer.expiresAt)<Date.now() || redemptions.has(key))throw new Error('Cupão indisponível.');
   redemptions.add(key);offer.used++;
  }
  row.paused=body.status==='suspended';
  row.access={status:body.status,planId:body.planId,expiresAt,revision:body.revision+1};row.activationRequestStatus='resolved';
  events.unshift({...event,action:'subscription.changed',next:body});
  return {ok:true};
 }
 throw new Error('Operação indisponível na demonstração.');
}
const demo=initStaffTools({request,workspace:$('admin')});
const operations=initConsole({request,tools:demo});
function selectRole(isAdmin){
 admin=isAdmin;demo.reset();operations.reset();
 $('role').textContent=admin?'Administração':'Apoio técnico';
 $('heading').textContent=admin?'Negócios e acessos':'Apoio às lojas';
 $('supportNote').hidden=admin;
 demo.apply({uid:admin?'gestao':'apoio',admin,canDiagnose:true,plans});
 if(admin)demo.show();
}
$('agent').onclick=()=>selectRole(false);
$('owner').onclick=()=>selectRole(true);
selectRole(true);
"""
script=script.replace(" $('supportNote').hidden=admin;"," $('supportNote').hidden=admin; $('simulate').hidden=!admin; $('simulation').close();")
import json
sim=json.dumps(Path('docs/Simulador-de-precos.html').read_text(),ensure_ascii=False).replace('</','<\\/')
script+="\n$('simulate').onclick=()=>{const f=$('simulation').querySelector('iframe');f.srcdoc="+sim+";$('simulation').showModal();};$('closeSimulation').onclick=()=>$('simulation').close();"
script=script.replace("Confirmei que o pagamento foi concluído na minha conta PayPal e conferi o valor e o cliente.","Simular confirmação de pagamento fictício. Usa o ID de teste TESTE000000000001.").replace('Acesso atualizado e alteração registada.', 'Simulação concluída. Nenhum acesso real foi alterado.')
s=s.replace('</body>', '<script>'+script+'</script></body>')
Path('docs/Demonstracao-equipa.html').write_text(s)
