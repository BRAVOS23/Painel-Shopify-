# Como entrar e gerir o Painel do Negócio

## Primeiro acesso do proprietário

1. Usa uma conta individual no painel. Confirma o email. Se já tens conta, usa a mesma.
2. No painel, abre **Perfil → Conta → Copiar UID**. Também podes entrar em `/equipa/` com o mesmo email e copiar o teu código, mesmo antes de receber autorização. Se só vires o plano Piloto, estás na área da loja. O plano da loja e a função na equipa são independentes. Na [consola Firebase](https://console.firebase.google.com/), o UID encontra-se em **Authentication → Users**, junto do email confirmado.
3. Na Cloudflare, o responsável pela publicação deve confirmar o titular da conta, abrir **Workers & Pages → painel-shopify → Settings → Variables and Secrets** e definir o UID do dono em `PLATFORM_ADMIN_UIDS` como segredo. Preservar outros administradores autorizados. A configuração fica no servidor. A conta de cada técnico deve ter o seu próprio UID em `PLATFORM_SUPPORT_UIDS`. Separar vários códigos por vírgulas. Nunca usar o mesmo acesso para toda a equipa.
4. Publicar a versão da aplicação e as definições do Worker. Entrar em **Perfil → Área da equipa** ou acrescentar `/equipa/` ao endereço do painel. Verificar que um cliente comum não entra e que o técnico vê apenas o diagnóstico. Se alguém deixar de trabalhar na equipa, retirar o seu código e revogar as sessões.
5. O modo de cobrança e o acesso dos clientes continuam independentes das permissões da equipa. Manter o piloto até preparar as contas existentes. Consultar a secção 20 do [manual](MANUAL-TECNICO-E-FUNCIONAL.md) antes de activar o controlo comercial.

## Recebimentos e renovação

Confirmar o recebimento dentro da conta do vendedor. Um comprovativo enviado pelo cliente pode estar errado ou já ter sido usado. Em **Negócios e acessos**, procurar a loja, confirmar o email, escolher **Gerir acesso**, seleccionar o plano, o estado e a data de validade. Para PayPal, registar o ID da transacção concluída e o equivalente recebido em MT. O formulário não cobra, não valida a transacção junto do PayPal e não converte moeda. Com o controlo comercial ligado, a expiração passa a conta para consulta e exportação.

Antes de oferecer PayPal, confirmar a elegibilidade da conta empresarial, a recepção e o levantamento no país de registo, a moeda e todas as taxas. Testar compras de baixo valor com cartões de bancos diferentes, com autorização dos titulares. Confirmar o custo líquido do levantamento, reembolso e renovação. Documentar a taxa de câmbio e o preço que o cliente verá antes de pagar.

Para automatizar mais tarde, associar uma encomenda de pagamento a uma única loja no servidor. Autorizar a activação só depois de validar o pagamento concluído junto do fornecedor, identificador, vendedor, loja, moeda e valor. Testar notificações duplicadas e fora de ordem, falhas, estornos, disputas e reembolsos antes de cobrar clientes. Um regresso à página de sucesso não prova pagamento.

## Verificação técnica local

Com Node 22 ou superior, Java 21, Python com Playwright e Chromium, instalar com `npm ci`. Usar o projecto de demonstração e emuladores de Authentication e Firestore com `npm run dev`. Em terminais separados do servidor, executar sucessivamente `npm test`, `npm run test:commercial`, `npm run test:team`, `npm run test:browser` e `npm run test:review`. O teste da equipa usa o projecto de dados isolado `demo-painel-staff` no mesmo emulador. `npm run check:worker` verifica a compilação sem publicar. Não usar credenciais de produção para os testes.

## Simular os preços de lançamento

Em **Área da equipa → Simular preços**, a administração pode ensaiar as três propostas iniciais de 10 USD por mês, 24 USD por trimestre e 99 USD por ano. A [versão para descarregar](Simulador-de-precos.html) funciona offline. Os exemplos são ilustrativos e não dependem de uma conta. O simulador não consulta dados de lojas, não altera os preços cobrados e não altera o plano do Firebase. Os preços iniciais e os custos fictícios são visíveis no código da ferramenta. Não incluir dados privados no ficheiro.

Para estimar o custo do Firestore, consultar a utilização do projecto na [consola Firebase](https://console.firebase.google.com/) e substituir as tarifas pelas da região e edição aplicáveis na [tabela do Firestore](https://cloud.google.com/firestore/pricing). A franquia diária é partilhada pelo projecto elegível. Picos acima da franquia num dia não são compensados por dias mais calmos. No Spark, atingir a quota pode impedir operações. O Blaze pode gerar cobranças. Um alerta de orçamento avisa, mas não impõe um tecto.

A lista de negócios apresenta os contadores disponíveis de registos guardados. Incluem linhas de pedidos, produtos, anúncios, movimentos e custos operacionais. O aviso aos 8 000 registos serve para planear a revisão do limite técnico de 10 000 registos no cálculo. Não mede as leituras facturadas. A sincronização do Worker evita consultar o catálogo num lote vazio.

O plano anual proposto custa mais 3 USD do que quatro trimestres. Decidir o valor final antes de publicar uma oferta comercial. Verificar a elegibilidade, a liquidação e as comissões dos meios de pagamento. O PayPal Business precisa de confirmação de recebimento e levantamento no país da conta. Para M-Pesa e e-Mola perguntar separadamente por adesão de particular, empresário em nome individual e sociedade, documentação, integração de cobrança em produção e custos.
