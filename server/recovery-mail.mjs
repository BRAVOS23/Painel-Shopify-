// Only this server-side adapter can see the sender's credentials.
const address=/^[^\s@<>\x00-\x1f\x7f]+@[^\s@<>\x00-\x1f\x7f]+\.[^\s@<>\x00-\x1f\x7f]+$/;
export function emailAddress(value){
 if(typeof value!=='string' || value.length>254)return '';
 const email=value.trim().toLowerCase();
 return address.test(email)?email:'';
}
export function recoveryMailer(env,fetcher=fetch){
 const key=env.BREVO_API_KEY?.trim(),from=emailAddress(env.RECOVERY_FROM_EMAIL);
 if(env.USE_FIREBASE_EMULATORS==='true' || !key || !from)return null;
 return {key,async send(to,code,purpose){
  const setup=purpose==='setup';
  const subject=setup?'Confirmar o email alternativo':'Recuperar acesso ao painel';
  const instruction=setup?'Para confirmar este endereço como email alternativo, introduz o código no teu perfil.':'Para escolheres uma nova palavra-passe, introduz o código no painel.';
  const response=await fetcher('https://api.brevo.com/v3/smtp/email',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
   headers:{'api-key':key,'Content-Type':'application/json',accept:'application/json'},
   body:JSON.stringify({sender:{email:from,name:'Painel do Negócio'},to:[{email:to}],subject,
    textContent:instruction+'\n\n'+code+'\n\nVálido durante 10 minutos. Nunca partilhes o código, mesmo com a equipa de apoio. Se não fizeste este pedido, ignora a mensagem.'})
  });
  if(!response.ok)throw new Error('Envio de email indisponível.');
 }};
}
