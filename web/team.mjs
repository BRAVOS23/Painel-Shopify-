import {initConsole} from './console.mjs';
import simulator from '../docs/Simulador-de-precos.html';
import {initializeApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,onAuthStateChanged,signInWithEmailAndPassword,signOut,setPersistence,browserSessionPersistence} from 'firebase/auth';
import {initStaffTools} from './staff-tools.mjs';
import {enableUidCopy} from './guidance.mjs';
const $=id=>document.getElementById(id);
const notice=$('notice');
const identifier=$('identifier');
const showUid=enableUidCopy($('uid'),$('copyUid'),$('uidStatus'));
let version=0;
async function start(){
 const response=await fetch('/api/config',{cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new Error();
 const config=await response.json();
 const auth=getAuth(initializeApp(config.firebase));
 if(config.emulators)connectAuthEmulator(auth,'http://'+location.hostname+':9099',{disableWarnings:true});
 async function request(path,options={}){
  const current=version;
  const token=await auth.currentUser?.getIdToken();
  if(!token || current!==version)throw new Error('Sessão terminada.');
  const res=await fetch('/api'+path,{...options,cache:'no-store',signal:AbortSignal.timeout(30000),
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}});
  const body=await res.json();
  if(current!==version)throw new Error('Sessão terminada.');
  if(!res.ok){
   if([401,403,423].includes(res.status))clear();
   throw Object.assign(new Error(body.error || 'Não foi possível concluir o pedido.'),{status:res.status});
  }
  return body;
 }
 const tools=initStaffTools({request,workspace:$('admin')});
 const operations=initConsole({request,tools});
 const simulation=$('simulation'),frame=simulation.querySelector('iframe');
 $('simulate').onclick=()=>{
  if($('simulate').hidden)return;
  if(!frame.hasAttribute('srcdoc'))frame.srcdoc=simulator;
  simulation.showModal();
 };
 $('closeSimulation').onclick=()=>simulation.close();
 function clear(user=auth.currentUser){
  simulation.close();frame.removeAttribute('srcdoc');$('simulate').hidden=true;
  tools.reset();operations.reset();
  $('team').hidden=true;$('access').hidden=false;
  $('noPermission').hidden=true;
  notice.after(identifier);
  const uid=user?.uid || '';
  identifier.hidden=!uid;
  showUid(uid);
  $('role').textContent='Área da equipa';
  notice.textContent='Acesso indisponível. Entra novamente para verificar as permissões.';
 }
 $('retry').onclick=()=>location.reload();
 $('signOut').onclick=async()=>{
  version++;clear(null);
  try{await signOut(auth);}catch{notice.textContent='Não foi possível terminar a sessão. Volta a tentar sair.';}
 };
 $('login').onsubmit=async event=>{
  event.preventDefault();
  const button=$('login').querySelector('button');
  button.disabled=true;
  try{
   await setPersistence(auth,browserSessionPersistence);
   await signInWithEmailAndPassword(auth,$('email').value.trim(),$('password').value);
   $('login').reset();
  }catch{notice.textContent='Não foi possível entrar. Verifica o email, a palavra-passe e a ligação.';}
  finally{button.disabled=false;}
 };
 onAuthStateChanged(auth,async user=>{
  const current=++version;
  clear(user);$('retry').hidden=true;$('signOut').hidden=!user;$('login').hidden=!!user;
  if(!user){notice.textContent='Usa a conta que o responsável autorizou para a equipa.';return;}
  notice.textContent='A confirmar as permissões…';
  try{
   const account=await request('/account');
   if(current!==version)return;
   if(account.accountStatus || !account.canDiagnose){
    notice.textContent='Esta conta não tem acesso à equipa.';
    $('noPermission').hidden=false;
    $('retry').hidden=false;
    return;
   }
   $('supportNote').before(identifier);
   $('role').textContent=account.admin?'Administração':'Apoio técnico';
   $('heading').textContent=account.admin?'Negócios e acessos':'Apoio às lojas';
   $('supportNote').hidden=account.admin;
   $('simulate').hidden=!account.admin;
   tools.apply(account);
   $('access').hidden=true;$('team').hidden=false;
   if(account.admin)await tools.show();
  }catch(error){
   if(current===version){notice.textContent=error.message;$('retry').hidden=false;}
  }
 });
 window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
}
start().catch(()=>{
 notice.textContent='Não foi possível iniciar a área da equipa.';
 $('retry').onclick=()=>location.reload();$('retry').hidden=false;
});
