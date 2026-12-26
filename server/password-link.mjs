// Só aceitamos o gestor de acções do projecto ou o emulador local de testes.
function resetAction(auth,link){
 if(typeof link!=='string' || link.length>4096)return false;
 const project=auth.projectId || auth.app?.options?.projectId;
 if(!project)return false;
 const local=project.startsWith('demo-') && (auth.emulator===true ||
  /^(127\.0\.0\.1|localhost):9099$/.test(globalThis.process?.env?.FIREBASE_AUTH_EMULATOR_HOST || ''));
 const url=new URL(link);
 const target=local?
  ['http://127.0.0.1:9099/emulator/action','http://localhost:9099/emulator/action']:
  [`https://${project}.firebaseapp.com/__/auth/action`];
 const params=url.searchParams;
 return target.includes(url.origin+url.pathname) && !url.username && !url.password && !url.hash &&
  [...params.keys()].every(key=>['mode','apiKey','oobCode','lang'].includes(key) && params.getAll(key).length===1) &&
  params.get('mode')==='resetPassword' && /^[\w-]{16,2048}$/.test(params.get('oobCode') || '') &&
  /^[\w-]+$/.test(params.get('apiKey') || '');
}

// A API cria a ligação por email. Confirma o UID antes e depois para não a
// entregar se a conta for desactivada ou se o email passar para outra pessoa.
export async function passwordLink(auth,uid,email){
 try{
  if(!uid || !email || typeof email!=='string')throw new Error();
  const check=async()=>{
   const user=await auth.getUser(uid);
   if(user.uid!==uid || user.disabled || user.emailVerified!==true ||
      user.email?.toLowerCase()!==email.toLowerCase())throw new Error();
   return user.email;
  };
  const primary=await check();
  const link=await auth.generatePasswordResetLink(primary);
  if(!resetAction(auth,link))throw new Error();
  await check();
  return link;
 }catch{
  // Mensagem neutra inclusive para erros que contêm o email ou o código.
  throw Object.assign(new Error('Não foi possível criar a ligação de recuperação.'),{status:503});
 }
}
