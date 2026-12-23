# Como entrar e gerir o Painel do Negócio

## Primeiro acesso do proprietário

1. Usa uma conta individual no painel. Confirma o email. Se já tens conta, usa a mesma.
2. Na [consola Firebase](https://console.firebase.google.com/), escolhe o projecto do painel e abre **Authentication → Users**. Procura o teu email confirmado e copia o **User UID**. Depois de publicar a nova versão, também podes entrar em `/equipa/` e ver o teu UID caso ainda não tenhas permissão.
3. No Cloudflare, o responsável pela publicação deve confirmar o titular da conta e configurar no Worker o UID do dono em `PLATFORM_ADMIN_UIDS`. Preservar outros administradores autorizados. A configuração fica no servidor. A conta de cada técnico deve ter o seu próprio UID em `PLATFORM_SUPPORT_UIDS`. Separar vários códigos por vírgulas. Nunca usar o mesmo acesso para toda a equipa.
4. Publicar a versão da aplicação e as definições do Worker. Entrar em **Perfil → Área da equipa** ou acrescentar `/equipa/` ao endereço do painel. Verificar que um cliente comum não entra e que o técnico vê apenas o diagnóstico. Se alguém deixar de trabalhar na equipa, retirar o seu código e revogar as sessões.
5. O modo de cobrança e o acesso dos clientes continuam independentes das permissões da equipa. Manter o piloto até preparar as contas existentes. Consultar a secção 20 do [manual](MANUAL-TECNICO-E-FUNCIONAL.md) antes de activar o controlo comercial.

## Recebimentos e renovação

Confirmar o recebimento dentro da conta do vendedor. Um comprovativo enviado pelo cliente pode estar errado ou já ter sido usado. Em **Negócios e acessos**, procurar a loja, confirmar o email, escolher **Gerir acesso**, seleccionar o plano, o estado e a data de validade. Para PayPal, registar o ID da transacção concluída e o equivalente recebido em MT. O formulário não cobra, não valida a transacção junto do PayPal e não converte moeda. Com o controlo comercial ligado, a expiração passa a conta para consulta e exportação.

Antes de oferecer PayPal, confirmar a elegibilidade da conta empresarial, a recepção e o levantamento no país de registo, a moeda e todas as taxas. Testar compras de baixo valor com cartões de bancos diferentes, com autorização dos titulares. Confirmar o custo líquido do levantamento, reembolso e renovação. Documentar a taxa de câmbio e o preço que o cliente verá antes de pagar.

Para automatizar mais tarde, associar uma encomenda de pagamento a uma única loja no servidor. Autorizar a activação só depois de validar o pagamento concluído junto do fornecedor, identificador, vendedor, loja, moeda e valor. Testar notificações duplicadas e fora de ordem, falhas, estornos, disputas e reembolsos antes de cobrar clientes. Um regresso à página de sucesso não prova pagamento.

## Verificação técnica local

Com Node 22 ou superior, Java 21, Python com Playwright e Chromium, instalar com `npm ci`. Usar o projecto de demonstração e emuladores de Authentication e Firestore com `npm run dev`. Em terminais separados do servidor, executar sucessivamente `npm test`, `npm run test:commercial`, `npm run test:team`, `npm run test:browser` e `npm run test:review`. O teste da equipa usa o projecto de dados isolado `demo-painel-staff` no mesmo emulador. `npm run check:worker` verifica a compilação sem publicar. Não usar credenciais de produção para os testes.
