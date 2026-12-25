import {checkoutDetails,checkoutFields,discover,suggestMap,validateMap} from './checkout-map.mjs';
import {readShopifyCSV,planImport} from './shopify-import.mjs';

const sample={
 name:'#1001',note_attributes:[
  {key:'Nome completo',value:'Cliente de exemplo'},{key:'WhatsApp',value:'840 000 001'},
  {key:'Bairro',value:'Malhangalene'},{key:'Província',value:'Maputo'},
  {key:'Hora preferida',value:'15h30'}
 ]
};
const $=id=>document.getElementById(id);
const addText=(parent,tag,text)=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;};
const stateLabels={pendente:'Pendente',concluido:'Concluído',remarcado:'Remarcado',cancelado:'Cancelado'};

export function initImportGuide(request){
 const backend=window.cloudBackend;
 const key=()=>backend.preferenceKey('lobo_shopify_field_map_v1');
 const fileInput=$('shopifyNativeFile'),section=$('shopifyMapSection'),box=$('shopifyMapBox');
 const action=$('shopifyNativeImportBtn'),result=$('shopifyNativeMsg'),check=$('shopifyCheck');
 let generation=0,current=null;
 function message(text,error=false){result.textContent=text;result.dataset.error=String(error);}
 function clear(keepFile=false){
  generation++;
  current=null;
  if(!keepFile)fileInput.value='';
  section.hidden=true;
  box.replaceChildren();$('shopifyValues').replaceChildren();
  for(const id of ['shopifyMapResumo','shopifyMapAviso','shopifyCheck','shopifyAdvice','shopifyPage'])$(id).textContent='';
  message('');
 }
 window.resetShopifyImport=()=>clear();
 $('accountDialog').addEventListener('close',()=>clear());
 $('shopifyClear').onclick=()=>clear();
 $('shopifyConnectHelp').onclick=()=>{$('accountTabIntegracoes').click();$('cloudShop').focus();};
 const link=document.createElement('button');
 link.id='shopifyFormHelp';link.type='button';link.className='btn-ghost';link.textContent='Configurar campos do formulário';
 $('cloudIntegrationsShopify').append(link);
 link.onclick=()=>{
  $('accountTabDados').click();
  $('shopifyImportGuide').closest('details').open=true;
  $('shopifyImportGuide').scrollIntoView({block:'start'});
  $('shopifyDiscover').focus({preventScroll:true});
 };
 function mapping(){
  return Object.fromEntries(checkoutFields.map(([key])=>[key,$('shopifyMap_'+key).value]));
 }
 function renderSample(){
  const {samples,index,plan,mode}=current,order=samples[index];
  const data=checkoutDetails(order,mapping()),entry=plan?.preview[index],row=entry?.record;
  const values={
   nome:data.nome,contacto:data.contacto,alternativo:data.alternativo,local:data.local,
   provincia:data.provincia,horario:data.horario || data.horarioPreferencia
  };
  for(const [name] of checkoutFields)$('sample_'+name).textContent=values[name] || 'Sem valor neste pedido';
  $('shopifyPrevious').disabled=index===0;
  $('shopifyNext').disabled=index===samples.length-1;
  $('shopifyPage').textContent=(mode==='demo'?'Exemplo':'Pedido')+' '+(index+1)+' de '+samples.length;
  const list=$('shopifyValues');list.replaceChildren();
  const info=[
   ['Referência',order.name || order.id],
   ['Cliente',row?.contacto || data.displayContact],
   ['Entrega',row?.local || data.local],
   ['Província',row?.provincia || data.provincia],
   ['Horário',row?(row.horario || row.horarioPreferencia):values.horario]
  ];
  if(!values.horario && !row)$('sample_horario').textContent='Este pedido não indica uma hora. Revê o campo escolhido ou consulta outro exemplo.';
  if(row)info.push(['Estado',stateLabels[row.status]],['No painel',entry.existing?'Já existe':'Novo pedido']);
  for(const [label,value] of info){addText(list,'dt',label);addText(list,'dd',value || 'Por preencher');}
 }
 function preview(){
  if(!current)return;
  const {mode,file}=current;
  current.plan=null;
  check.dataset.error='false';action.disabled=true;
  try{
   const map=validateMap(mapping());
   if(mode==='csv'){
    const sales=backend.read('vendas'),products=backend.read('produtos');
    const plan=planImport(file,map,sales,products);
    current.plan=plan;
    current.source=JSON.stringify([sales,products]);
    check.textContent=[
     'Novos pedidos — '+plan.created+'. Registos a actualizar — '+plan.updated+'.',
     plan.unchanged?'Pedidos sem alterações — '+plan.unchanged+'.':'',
     plan.duplicates?'Repetições ignoradas — '+plan.duplicates+'.':'',
     plan.missingPhone?'Sem telefone identificado — '+plan.missingPhone+'. Revê o contacto.':'',
     plan.missingPlace?'Sem local de entrega — '+plan.missingPlace+'.':'',
     plan.missingTime?'Sem horário ou preferência — '+plan.missingTime+'. Confere o campo Horário de entrega.':'',
     plan.unknown.length?'Produtos sem correspondência — '+plan.unknown.slice(0,3).join(', ')+'. Confere os custos em Produtos.':''
    ].filter(Boolean).join(' ');
    action.disabled=!backend.canWrite() || !(plan.created || plan.updated);
   }else{
    check.textContent=mode==='demo'?'Exemplo fictício. Podes mudar os campos à vontade. Nenhum pedido será importado.':'Só os nomes dos campos serão guardados na ligação da tua loja.';
    action.disabled=!backend.canWrite();
   }
  }catch(error){check.dataset.error='true';check.textContent=error.message;}
  renderSample();
 }
 function start(data){
  const {mode,samples,saved={}}=data;
  current={...data,index:0,owner:key()};
  const keys=discover(samples),initial=suggestMap(keys,saved);
  const missing=checkoutFields.filter(([name])=>saved[name] && !keys.includes(saved[name]));
  $('shopifyMapResumo').textContent=(mode==='live'?data.shop+' · ':'')+(keys.length?'Campos encontrados — '+keys.length+'.':'Não encontrámos campos do formulário neste conjunto de pedidos. Usa os dados de envio da Shopify ou escolhe pedidos com o formulário preenchido.');
  $('shopifyMapAviso').textContent='Escolhe o nome que usas no formulário. Por exemplo, associa “WhatsApp” a “Contacto principal”. Sem correspondência, usamos os dados de envio e o horário reconhecido, se existirem.'+
   (missing.length?' Não aparecem nesta amostra — '+missing.map(([,label])=>label).join(', ')+'. Confirma as escolhas.':'');
  for(const [name,label] of checkoutFields){
   const field=document.createElement('div');field.className='field';
   const id='shopifyMap_'+name;
   addText(field,'label',label).htmlFor=id;
   const select=document.createElement('select');select.id=id;
   select.add(new Option('Padrão da Shopify',''));
   for(const option of keys)select.add(new Option(option,option));
   if(saved[name] && !keys.includes(saved[name]))select.add(new Option(saved[name]+' · guardado',saved[name]));
   select.value=saved[name] && !keys.includes(saved[name])?saved[name]:initial[name];
   field.append(select);
   const hint=addText(field,'small','');hint.id='sample_'+name;select.setAttribute('aria-describedby',hint.id);
   box.append(field);
  }
  $('shopifyAdvice').textContent=mode==='demo'?'Quando estiveres pronto, escolhe um CSV ou lê o formulário da tua loja.':mode==='live'?'Para preencher horários em falta em pedidos já guardados, usa Pedidos → Relatórios → Verificar estados e horários na Shopify. As horas locais e os reagendamentos são preservados.':'Usa apenas o ficheiro da tua loja. O Id identifica cada pedido. A reimportação actualiza os estados sem substituir notas editadas nem reagendamentos. As escolhas do CSV ficam neste navegador.';
  action.hidden=mode==='demo';
  action.textContent=mode==='live'?'Guardar para esta loja':'Guardar mapeamento e importar';
  $('shopifyClear').textContent=mode==='demo'?'Fechar exemplo':'Cancelar';
  section.hidden=false;message('');preview();
 }
 box.onchange=preview;
 $('shopifyPrevious').onclick=()=>{if(current?.index>0){current.index--;renderSample();}};
 $('shopifyNext').onclick=()=>{if(current && current.index+1<current.samples.length){current.index++;renderSample();}};
 $('editShopifyFields').onclick=()=>$('shopifyMap_nome').focus();
 $('shopifyDemo').onclick=()=>{clear();start({mode:'demo',samples:[sample]});};
 $('shopifyDiscover').onclick=async()=>{
  clear();
  const owner=key(),id=generation;
  message('A consultar os últimos pedidos da loja…');
  try{
   const {samples,mapping,shop,revision}=await request('/shopify/form');
   if(owner!==key() || id!==generation)return;
   if(!samples.length)throw new Error('Ainda não há pedidos disponíveis. Envia um pedido de teste na loja ou experimenta o exemplo.');
   start({mode:'live',samples,saved:mapping,shop,revision});
  }catch(error){if(id===generation && owner===key())message(error.message,true);}
 };
 fileInput.onchange=async()=>{
  clear(true);
  const selected=fileInput.files[0],owner=key(),id=generation;
  if(!selected)return;
  message('A verificar o ficheiro…');
  try{
   if(selected.size>12*1024*1024)throw new Error('O CSV ultrapassa 12 MB. Exporta um período mais curto.');
   const text=await selected.text();
   if(id!==generation || owner!==key())return;
   const file=readShopifyCSV(text);
   let saved={};
   try{saved=validateMap(JSON.parse(localStorage.getItem(owner)));}catch{}
   start({mode:'csv',file,samples:file.groups.map(group=>group.order),saved});
  }catch(error){if(id===generation && owner===key()){fileInput.value='';message(error.message,true);}}
 };
 action.onclick=async()=>{
  if(!current || current.mode==='demo' || current.owner!==key() || !backend.canWrite() || action.disabled)return;
  const session=current;
  try{
   const map=validateMap(mapping());
   if(session.mode==='live'){
    action.disabled=true;
    await request('/shopify/form',{method:'POST',body:JSON.stringify({shop:session.shop,revision:session.revision,mapping:map})});
    if(current!==session || key()!==session.owner)return;
    clear();message('Campos guardados para '+session.shop+'. Para recuperar horários em falta, vai a Pedidos → Relatórios → Verificar estados e horários na Shopify.');
    return;
   }
   if(!backend.ready())throw new Error('Aguarda a gravação dos dados antes de importar.');
   if(session.source!==JSON.stringify([backend.read('vendas'),backend.read('produtos')])){
    preview();throw new Error('Os pedidos ou produtos mudaram. Confirma a nova prévia antes de importar.');
   }
   const {records,created,updated}=session.plan;
   if(backend.save('vendas',records)===false)throw new Error('Não tens acesso para importar pedidos.');
   let saved=true;
   try{localStorage.setItem(session.owner,JSON.stringify(map));}catch{saved=false;}
   clear();
   message(created+(created===1?' pedido novo':' pedidos novos')+', '+updated+(updated===1?' registo atualizado':' registos atualizados')+'. Aguarda a indicação “Dados guardados” antes de sair.'+(saved?'':' Não foi possível guardar a correspondência neste navegador.'));
   window.applyCloudState(Object.fromEntries(['fluxo','vendas','produtos','ads','operacional'].map(name=>[name,backend.read(name)])));
  }catch(error){if(current===session){message(error.message,true);if(session.mode==='live')action.disabled=false;}}
 };
}
