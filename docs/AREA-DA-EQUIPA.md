# Como entrar e gerir o Painel do Negócio

[Guia ilustrado do proprietário (PDF)](Guia-do-proprietario.pdf)

[Como activar a recuperação pelo segundo email](EMAIL-ALTERNATIVO.md)

## Primeiro acesso do proprietário

1. Usa uma conta individual no painel. Confirma o email. Se já tens conta, usa a mesma.
2. No painel, abre **Perfil → Conta → Copiar UID**. Também podes entrar em `/equipa/` com o mesmo email e copiar o teu código, mesmo antes de receber autorização. Se só vires o plano Piloto, estás na área da loja. O plano da loja e a função na equipa são independentes. Na [consola Firebase](https://console.firebase.google.com/), o UID encontra-se em **Authentication → Users**, junto do email confirmado.
3. A publicação de produção identifica a conta do proprietário pela impressão digital em `PLATFORM_OWNER_UID_SHA256` nas variáveis do Worker em `wrangler.jsonc`. O servidor calcula-a sobre o projecto e o UID da sessão verificada. O UID em texto fica fora do repositório. Para transferir a propriedade, confirma o novo titular, autoriza a nova conta, retira a impressão digital antiga da configuração e publica. Revoga a sessão anterior. O valor em `wrangler.jsonc` volta a ser aplicado na publicação seguinte, por isso uma mudança apenas na consola não basta.
4. Para administradores adicionais usa o segredo `PLATFORM_ADMIN_UIDS` na Cloudflare em **Workers & Pages → painel-shopify → Settings → Variables and Secrets**. Preserva os administradores autorizados. Para diagnóstico sem acesso financeiro, usa `PLATFORM_SUPPORT_UIDS`. Separa códigos por vírgulas. Cada pessoa deve usar uma conta própria.
5. Publicar a versão da aplicação e as definições do Worker. Entrar em **Perfil → Área da equipa** ou acrescentar `/equipa/` ao endereço do painel. Verificar que um cliente comum não entra e que o técnico vê apenas o diagnóstico. Se alguém deixar de trabalhar na equipa, retirar o seu código e revogar as sessões.
6. O modo de cobrança e o acesso dos clientes continuam independentes das permissões da equipa. Manter o piloto até preparar as contas existentes. Consultar a secção 20 do [manual](MANUAL-TECNICO-E-FUNCIONAL.md) antes de activar o controlo comercial.

## As seis áreas da administração

- **Lojas** coloca os pedidos de acesso e as renovações próximas no topo das contas carregadas. Selecciona os cartões para filtrar por pedidos de acesso, lojas activas ou em teste e acessos que expiram nos próximos sete dias. O cartão **Contas carregadas** limpa a pesquisa e o filtro. Usa **Mais negócios** para alargar a pesquisa. **Suspender** bloqueia alterações e sincronizações, inclusive no piloto, mantendo a consulta e a exportação. **Reabrir** repõe as condições anteriores. Uma assinatura expirada ou suspensa no próprio plano requer uma nova validade em **Gerir acesso**.
- **Recebimentos** soma as activações pagas que a equipa registou no mês de Maputo, depois dos descontos e antes das comissões. Não inclui as vendas das lojas nem os testes gratuitos. Se houver mais páginas, os totais são parciais até carregares o resto. Guarda os comprovativos separadamente e confere o saldo junto do meio de pagamento. A eliminação de uma conta retira os movimentos dessa loja do histórico.
- **Promoções** permite criar, pausar ou reactivar um cupão de 1 a 90%. Define o limite de lojas e o último dia. Partilha o código e confirma o preço com o cliente antes da cobrança. Depois de verificares o recebimento, escolhe o cupão em **Lojas → Gerir acesso**, indica o preço original e o valor efectivamente pago em MT. Cada loja pode usar o mesmo código uma vez. O servidor confere o valor e os limites ao gravar.
- **Aparência** permite personalizar o painel de todas as lojas. A preferência individual de modo claro ou escuro continua disponível.
- **Domínio e ligações** indica o endereço e os serviços configurados. Podes copiar os endereços de regresso e das notificações. A associação do domínio e o DNS continuam na Cloudflare. A configuração presente não garante uma sessão válida em cada loja. Para investigar uma loja, usa **Ver integrações**.
- **Histórico** permite rever consultas técnicas, mudanças de acesso, cupões e publicação do tema. Os técnicos só têm acesso ao diagnóstico por UID. Usa o diagnóstico para orientar a loja sem pedir a sua palavra-passe.

A [demonstração offline](Demonstracao-equipa.html) usa apenas dados inventados. Recria-a com `python3 scripts/demo-equipa.py` depois de alterar a interface ou o simulador.

## Personalizar o painel

1. Abre **Aparência → Estilo**. Escolhe uma paleta ou indica uma cor personalizada. O painel ajusta o contraste nos modos claro e escuro. Escolhe também o símbolo, o tipo de letra e o formato dos cantos.
2. Experimenta os botões **Telemóvel** e **Escuro**. A pré-visualização mostra dados fictícios e ilustra o Resumo e o Novo pedido. Os tamanhos e as posições no painel real adaptam-se ao dispositivo.
3. Selecciona um texto directamente no exemplo ou abre **Textos**. Podes alterar 41 textos, incluindo o nome apresentado no painel, os quatro menus, cartões e atalhos do Resumo, os títulos do formulário de pedido, os 14 rótulos dos seus campos e sete exemplos de preenchimento. Deixa um texto vazio para repor o original. O editor mantém a função dos campos, as unidades e os cálculos. Evita mudar o sentido de um valor ao dar-lhe outro nome.
4. Podes mudar de secção e voltar ao rascunho enquanto a página continua aberta. Ao sair ou recarregar perdes as alterações por publicar. **Descartar** regressa à versão publicada. **Repor tema original** prepara uma pré-visualização do tema de origem.
5. Quando estiveres satisfeito, usa **Publicar nas lojas**. A publicação afecta todas as contas na próxima entrada e fica registada no Histórico. Se outra pessoa tiver entretanto publicado uma alteração, o servidor pede que recarregues o tema antes de prosseguir.
6. Para recuperar uma versão, abre **Histórico** e escolhe **Ver versão anterior** na publicação correspondente. Confere a pré-visualização e publica. Podes repetir este processo para desfazer a recuperação.

O editor actua nas áreas indicadas do Painel do Negócio. O site público, a loja Shopify, os emails e os documentos comerciais mantêm a sua configuração própria. Nunca coloques dados privados nos textos da plataforma.

## Recebimentos e renovação

Confirmar o recebimento dentro da conta do vendedor. Um comprovativo enviado pelo cliente pode estar errado ou já ter sido usado. Em **Negócios e acessos**, procurar a loja, confirmar o email, escolher **Gerir acesso**, seleccionar o plano, o estado e a data de validade. Para PayPal, registar o ID da transacção concluída e o equivalente recebido em MT. O formulário não cobra, não valida a transacção junto do PayPal e não converte moeda. Com o controlo comercial ligado, a expiração passa a conta para consulta e exportação.

Antes de oferecer PayPal, confirmar a elegibilidade da conta empresarial, a recepção e o levantamento no país de registo, a moeda e todas as taxas. Testar compras de baixo valor com cartões de bancos diferentes, com autorização dos titulares. Confirmar o custo líquido do levantamento, reembolso e renovação. Documentar a taxa de câmbio e o preço que o cliente verá antes de pagar.

Para automatizar mais tarde, associar uma encomenda de pagamento a uma única loja no servidor. Autorizar a activação só depois de validar o pagamento concluído junto do fornecedor, identificador, vendedor, loja, moeda e valor. Testar notificações duplicadas e fora de ordem, falhas, estornos, disputas e reembolsos antes de cobrar clientes. Um regresso à página de sucesso não prova pagamento.

## Verificação técnica local

Com Node 22 ou superior, Java 21, Python com Playwright e Chromium, instalar com `npm ci`. Usar o projecto de demonstração e emuladores de Authentication e Firestore com `npm run dev`. Em terminais separados do servidor, executar sucessivamente `npm test`, `npm run test:commercial`, `npm run test:team`, `npm run test:browser` e `npm run test:review`. O teste da equipa usa o projecto de dados isolado `demo-painel-staff` no mesmo emulador. `npm run check:worker` verifica a compilação sem publicar. Não usar credenciais de produção para os testes.

## Simular os preços de lançamento

Em **Área da equipa → Simular preços**, a administração pode ensaiar as três propostas iniciais de 10 USD por mês, 24 USD por trimestre e 99 USD por ano. A [versão para descarregar](Simulador-de-precos.html) funciona offline. Os exemplos são ilustrativos e não dependem de uma conta. O simulador não consulta dados de lojas, não altera os preços cobrados e não altera o plano do Firebase. Os preços iniciais e os custos fictícios são visíveis no código da ferramenta. Não incluir dados privados no ficheiro.

O simulador começa com valores hipotéticos. Se usas o endereço incluído da Cloudflare, o domínio próprio pode ficar a zero. Considera o custo adicional da IA, alojamento, impostos, apoio técnico, cópias de segurança, conversão cambial, contestações e reembolsos. A aplicação não envia cada pedido a uma IA. O campo Airtm simula as despesas que indicares e não confirma elegibilidade nem movimenta dinheiro. Verifica as rotas disponíveis na tua conta e o montante líquido no levantamento.

Para estimar o custo do Firestore, consultar a utilização do projecto na [consola Firebase](https://console.firebase.google.com/) e substituir as tarifas pelas da região e edição aplicáveis na [tabela do Firestore](https://cloud.google.com/firestore/pricing). A franquia diária é partilhada pelo projecto elegível. Picos acima da franquia num dia não são compensados por dias mais calmos. No Spark, atingir a quota pode impedir operações. O Blaze pode gerar cobranças. Um alerta de orçamento avisa, mas não impõe um tecto.

A lista de negócios apresenta os contadores disponíveis de registos guardados. Incluem linhas de pedidos, produtos, anúncios, movimentos e custos operacionais. O aviso aos 8 000 registos serve para planear a revisão do limite técnico de 10 000 registos no cálculo. Não mede as leituras facturadas. A sincronização do Worker evita consultar o catálogo num lote vazio.

O plano anual proposto custa mais 3 USD do que quatro trimestres. Decidir o valor final antes de publicar uma oferta comercial. Verificar a elegibilidade, a liquidação e as comissões dos meios de pagamento. O PayPal Business precisa de confirmação de recebimento e levantamento no país da conta. Para M-Pesa e e-Mola perguntar separadamente por adesão de particular, empresário em nome individual e sociedade, documentação, integração de cobrança em produção e custos.
