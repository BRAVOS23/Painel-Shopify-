const $=id=>document.getElementById(id);
const click=id=>()=>$(id).click();
const integrations=()=>window.openAccountMenu('Integracoes');
const formFields=()=>{
 integrations();
 $('shopifyFormHelp').click();
};
const startOrder=()=>window.cloudBackend.canWrite()?$('summaryNewOrder').click():window.openAccountMenu();
const newProduct=()=>window.cloudBackend.canWrite()?window.openProductEditor(false):window.openAccountMenu();
const details=()=>{
 $('orderExtraFields').open=true;
 $('vDescricao').focus();
};
function topics(){
 const canWrite=window.cloudBackend.canWrite();
 return {
  Resumo:['O que mostram os números?',
   'Escolhe o mês no topo. A receita inclui os pedidos concluídos. Para estimar o lucro, o painel desconta a mercadoria, as entregas e os restantes gastos registados.',
   'Toca numa entrega para abrir o pedido. Usa Ver lista para consultar o mês inteiro.',
   [canWrite?'Criar pedido':'Consultar acesso',startOrder],['Ligar Shopify e Meta Ads',integrations]],
  entregas:['Como preparar as entregas?',
   'Escolhe a semana e abre a seta do pedido para ver os detalhes. Para gerar um PDF ou mudar várias datas, usa Seleccionar pedidos e marca as entregas.',
   'Falta a hora da Shopify? Confirma o campo no formulário. Depois abre Relatórios e verifica os estados e horários.',
   ['Configurar o formulário',formFields],['Ver relatórios',click('subnavVendasRelatorios')]],
  pedidos:['Como encontrar um pedido?',
   'Confirma o período e o estado. Pesquisa pelo nome, número de telefone, produto, local ou por uma palavra da nota.',
   'Abre a seta para editar ou reagendar. As notas acompanham o PDF e a exportação CSV. Evita incluir dados privados.',
   ['Pesquisar na lista',()=>$('vendaBusca').focus()],['Importar pedidos',formFields]],
  relatorios:['O que conta no relatório?',
   'O período usa a data de entrega. Um pedido com vários artigos conta uma vez. A taxa de sucesso compara as entregas concluídas com o total de concluídas e canceladas.',
   'Se faltar a hora, confirma o campo da loja e usa Verificar estados e horários na Shopify. Para trazer pedidos em falta, a importação usa a data de criação.',
   ['Configurar o formulário',formFields],['Ver lista',click('subnavVendasPedidos')]],
  novo:['Como preencher o pedido?',
   'Indica o contacto, o local e a data combinada. Escreve uma hora como 14h30 ou uma preferência como “de manhã”. O resumo mostra o que ficará registado.',
   'Indica o total a cobrar por todas as unidades. O custo do entregador é uma despesa separada. Na nota podes guardar instruções para a entrega.',
   ['Escrever uma nota',details],['Consultar taxa de entrega',()=>{window.openAccountMenu();$('deliverySettings').scrollIntoView({block:'start'});}]],
  Produtos:['Como gerir o stock?',
   'Adiciona o produto, o custo de uma unidade e a quantidade por local. Se já existe na Shopify, liga-o ao artigo do painel para manter o nome actualizado.',
   'Activa o desconto de stock para retirar as unidades quando concluis um pedido. Reabrir ou cancelar devolve as unidades. O stock da Shopify mantém-se independente.',
   [canWrite?'Adicionar produto':'Consultar acesso',newProduct],['Ver integrações',integrations]],
  resultados:['Como conferir o lucro?',
   'Selecciona o período, confirma os custos dos produtos e abre Custos do período. Um custo em falta pode fazer o lucro parecer maior.',
   'Confere a despesa de anúncios antes de a registares manualmente. A ligação ao Meta Ads pode já ter importado o valor.',
   ['Ver gastos',click('subnavMetGastos')],['Consultar produtos',click('tabBtnProdutos')]],
  gastos:['Onde registar cada gasto?',
   'Usa Anúncios para despesas de publicidade, Loja para serviços e subscrições e Outros para gastos como embalagens ou combustível.',
   'O custo de mercadoria vem dos produtos e a entrega é contabilizada no pedido. Evita voltar a registar esses valores aqui.',
   [canWrite?'Registar gasto':'Consultar acesso',canWrite?click('registerExpense'):()=>window.openAccountMenu()],['Ver resultados',click('subnavMetResultados')]]
 };
}

export function fillContextHelp(detail,close,firstSteps){
 const area=detail.closest('.section').id.slice(3);
 const view=area==='Vendas'?$('secVendas').dataset.view:area==='Metricas'?($('subnavMetGastos').classList.contains('active')?'gastos':'resultados'):area;
 const [title,info,tip,...actions]=topics()[view] || topics().Resumo;
 const summary=document.createElement('summary');
 summary.textContent=title;
 const text=document.createElement('p'),hint=document.createElement('span');
 text.textContent=info+' ';
 hint.textContent=tip;
 text.append(hint);
 const links=document.createElement('div');
 links.className='context-links';
 for(const [label,activate] of [...actions,['Primeiros passos',firstSteps]]){
  const button=document.createElement('button');
  button.type='button';
  button.className='btn-ghost';
  button.textContent=label;
  button.onclick=()=>{close();activate();};
  links.append(button);
 }
 detail.replaceChildren(summary,text,links);
}
