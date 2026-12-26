# Activar a recuperação por um segundo email

A recuperação pelo email principal continua a funcionar através do Firebase. Para o endereço alternativo, o painel envia um código através da Brevo. A loja mantém a mesma conta, os seus dados e as permissões anteriores.

## O que a loja pode fazer já

1. Abrir **Perfil → Conta → Recuperar acesso por email → Adicionar email alternativo**.
2. Escolher um endereço pessoal diferente do principal e confirmar a palavra-passe actual.
3. Se aparecer **Guardar por confirmar**, ainda falta configurar o envio de códigos. O endereço fica guardado, sem poder recuperar a conta. Quando o envio estiver disponível, usar **Verificar email** e pedir o código.
4. Se aparecer **Enviar código**, usar esse botão e introduzir os oito dígitos recebidos dentro de dez minutos. Aguardar a indicação **Confirmado**. Ao substituir um email já confirmado, a troca só entra em vigor após confirmação do novo endereço.

## O que o proprietário precisa de configurar uma única vez

Usar um remetente da plataforma para todas as lojas. Cada cliente só tem de confirmar o seu próprio endereço.

1. Na [Brevo](https://www.brevo.com/), configurar um remetente autorizado para emails transaccionais. Concluir a verificação do endereço e, se for pedida, a autenticação do domínio. Confirmar que a conta pode enviar para destinatários reais e verificar os limites e custos do plano escolhido.
2. Nas definições **SMTP & API**, criar uma chave de API dedicada ao painel. Guardá-la num gestor de palavras-passe. Nunca a enviar por chat ou publicar no GitHub.
3. Na [Cloudflare](https://dash.cloudflare.com/), abrir **Workers & Pages → painel-shopify → Settings → Variables and Secrets**. Em produção, adicionar dois valores do tipo **Secret** e publicar a configuração.

| Nome | Valor |
| --- | --- |
| `BREVO_API_KEY` | Chave da API da Brevo |
| `RECOVERY_FROM_EMAIL` | Endereço exacto do remetente verificado, sem nome ou parênteses |

4. Em **Área da equipa → Domínio e ligações**, confirmar que **Email alternativo** aparece como **Configurado**. Este indicador confirma a presença das definições. A entrega e as permissões só ficam comprovadas com o teste abaixo.
5. Com uma conta de teste de email principal confirmado, adicionar um segundo endereço que se possa consultar. Depois de confirmado, terminar a sessão. Na página de entrada, escolher **Recuperar acesso → Usar email alternativo**. Indicar ambos os endereços, introduzir o novo código e escolher uma nova palavra-passe. Entrar com o email principal e confirmar que o UID, a loja e o acesso são os mesmos. Remover o endereço de teste no fim.

### Se o código não chegar

- Verificar o endereço e a pasta de spam. Aguardar pelo menos um minuto entre pedidos. Há um limite de cinco envios por hora por conta para cada finalidade e cinco tentativas por código.
- Consultar a actividade dos emails transaccionais da Brevo, o estado do remetente e as quotas. O painel não revela a quem tenta entrar se os endereços pertencem a alguma conta.
- Se o código chegar e a redefinição falhar, a equipa técnica deve verificar se a conta de serviço do Worker pode consultar utilizadores e gerar ligações de redefinição no projecto Firebase. O adaptador usa Identity Toolkit, `accounts:lookup` e `accounts:sendOobCode` com `returnOobLink`. Verificar o gestor de acções padrão do Firebase. Não atribuir o papel de proprietário do projecto.
- Se for preciso suspender os envios, remover a chave na Cloudflare e publicar a configuração. O método principal mantém-se disponível. Ao trocar a chave, pedir novos códigos.

## Protecção dos dados

O segundo endereço fica separado dos dados comerciais e dos relatórios da equipa. Quem tiver acesso à caixa de correio confirmada e conhecer o email principal pode redefinir a palavra-passe. Por isso, usar uma caixa privada e proteger ambas com autenticação em dois passos. A Brevo recebe o destinatário e a mensagem com o código. Rever os acessos e a retenção de mensagens junto do fornecedor antes do lançamento.

O servidor guarda uma prova do código, o prazo e o número de tentativas. Não inclui os códigos, as ligações ou as chaves nas exportações. A eliminação da conta apaga o registo de recuperação. Os testes automáticos usam contas fictícias e uma caixa de correio simulada.
