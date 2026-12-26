import {confirmPasswordReset,reauthenticateWithCredential,EmailAuthProvider} from 'firebase/auth';
import {infoButton} from './info.mjs';
const $=id=>document.getElementById(id);
const noService='O envio para um email alternativo ainda não está activo. Podes continuar a usar o email principal.';
const digits='autocomplete="one-time-code" inputmode="numeric" minlength="8" maxlength="8" pattern="[0-9]{8}" placeholder="8 dígitos"';

export function initRecoverySettings(auth,request){
 const details=$('profileRecovery');
 details.insertAdjacentHTML('beforeend',`
  <section id="alternateSettings">
   <div class="mini-heading"><strong>Email alternativo</strong></div>
   <p id="alternateAddress" hidden></p>
   <div class="alternate-actions" hidden>
    <button type="button" id="alternateEdit" class="btn-ghost"></button>
    <button type="button" id="alternateRemove" class="profile-action">Remover</button>
   </div>
   <form id="alternateForm" hidden>
    <label for="alternateEmail">Outro endereço de email</label>
    <input type="email" id="alternateEmail" autocomplete="off" maxlength="254" spellcheck="false" required>
    <label for="alternatePassword">Palavra-passe actual</label>
    <input type="password" id="alternatePassword" autocomplete="current-password" required>
    <label for="alternateProof">Código recebido no outro email</label>
    <input id="alternateProof" ${digits} required>
    <div class="alternate-actions">
     <button type="submit" class="btn-primary"></button>
     <button type="button" id="alternateBack" class="profile-action"></button>
    </div>
   </form>
   <p id="alternateFeedback" role="status" aria-live="polite"></p>
  </section>`);
 const container=$('alternateSettings'),actions=container.querySelector('.alternate-actions'),form=$('alternateForm');
 container.querySelector('.mini-heading').append(infoButton('Email alternativo','Escolhe um segundo email a que só tu tens acesso. Confirma-o com o código enviado. Se perderes o acesso ao principal, escolhe Recuperar acesso na entrada e usa os dois endereços. O email de entrada mantém-se.'));
 const address=$('alternateAddress'),email=$('alternateEmail'),password=$('alternatePassword'),code=$('alternateProof');
 const feedback=$('alternateFeedback'),submit=form.querySelector('[type=submit]'),back=$('alternateBack');
 const edit=$('alternateEdit'),remove=$('alternateRemove');
 let session=0,saved,mode;
 function message(text,error=false){
  feedback.textContent=text;
  feedback.dataset.state=error?'error':'ok';
 }
 function view(next,focus=true){
  mode=next;
  form.reset();
  const setup=next==='start',verify=next==='confirm',deleting=next==='remove',summary=next==='summary';
  actions.hidden=!summary;
  remove.hidden=!saved.email && !saved.pending && !saved.draft;
  edit.textContent=saved.pending && saved.available?'Confirmar código':saved.draft && saved.available?'Verificar email':saved.email || saved.draft?'Alterar email':'Adicionar email alternativo';
  address.textContent=saved.email?'Confirmado · '+saved.email:'';
  address.hidden=!address.textContent;
  form.hidden=summary;
  submit.textContent=setup?(saved.available?'Enviar código':'Guardar por confirmar'):verify?'Confirmar código':'Remover email';
  back.textContent=verify?'Alterar ou reenviar':'Cancelar';
  for(const [input,show] of [[email,setup],[password,setup || deleting],[code,verify]]){
   input.hidden=input.disabled=!show;
   input.labels[0].hidden=!show;
  }
  if(setup)email.value=saved.pending || saved.draft || '';
  if(verify)message('Enviámos um código para '+saved.pending+'. É válido por 10 minutos.');
  else if(deleting)message('Ao remover, só poderás recuperar o acesso pelo email principal.');
  else if(summary && saved.draft)message('Por confirmar · '+saved.draft+(saved.available?' · Pede um código para o activar.':' · Ainda não serve para recuperar a conta.'));
  else if(!saved.available && (setup || saved.email))message(noService);
  else if(saved.pending && summary)message('Por confirmar · '+saved.pending);
  else message('');
  if(focus)requestAnimationFrame(()=>{if(details.open && mode===next)(summary?edit:setup?email:verify?code:password).focus();});
 }
 function clear(){
  session++;saved=null;mode=null;
  submit.disabled=back.disabled=email.readOnly=code.readOnly=password.readOnly=false;
  form.reset();actions.hidden=form.hidden=address.hidden=true;
  address.textContent='';message('');
 }
 details.addEventListener('toggle',async()=>{
  clear();
  if(!details.open || !auth.currentUser)return;
  const current=session;
  message('A consultar…');
  try{
   const data=await request('/account/recovery');
   if(current!==session)return;
   saved=data;view('summary',false);
  }catch{if(current===session)message('Não foi possível consultar o email alternativo. Fecha e volta a abrir esta secção.',true);}
 });
 $('accountDialog').addEventListener('close',clear);
 edit.onclick=()=>view(saved.pending && saved.available?'confirm':'start');
 back.onclick=()=>view(mode==='confirm'?'start':'summary');
 remove.onclick=()=>view('remove');
 form.onsubmit=async event=>{
  event.preventDefault();
  if(!saved || !mode || submit.disabled)return;
  const current=session,user=auth.currentUser,action=mode,body={revision:saved.revision};
  if(action==='start'){
   body.email=email.value.trim();
   if(body.email.toLowerCase()===user.email.toLowerCase()){message('Indica um email diferente do principal.',true);email.focus();return;}
  }
  if(action==='confirm')body.code=code.value;
  submit.disabled=back.disabled=email.readOnly=code.readOnly=password.readOnly=true;
  message('A confirmar…');
  try{
   if(action!=='confirm'){
    const credential=EmailAuthProvider.credential(user.email,password.value);
    password.value='';
    await reauthenticateWithCredential(user,credential);
    if(current!==session || user!==auth.currentUser)return;
   }
   const data=await request('/account/recovery/'+action,{method:'POST',body:JSON.stringify(body)});
   if(current!==session)return;
   saved=data;
   view(action==='start' && data.pending?'confirm':'summary');
   if(action!=='start')message(action==='confirm'?'Email alternativo confirmado.':'Email alternativo removido.');
  }catch(error){
   if(current!==session)return;
   message(error.code?.startsWith('auth/')?'Não foi possível confirmar a palavra-passe. Tenta novamente.':error.message,true);
   if(action==='confirm')code.select();
  }finally{
   if(current===session)submit.disabled=back.disabled=email.readOnly=code.readOnly=password.readOnly=false;
  }
 };
 return clear;
}

async function postRecovery(action,body){
 let response;
 try{
  response=await fetch('/api/recovery/'+action,{method:'POST',credentials:'omit',cache:'no-store',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)});
 }catch{throw new Error('Verifica a ligação à internet e tenta novamente.');}
 const result=await response.json().catch(()=>null);
 if(!result || !response.ok)throw new Error(result?.error || 'Não foi possível recuperar o acesso.');
 return result;
}

export function initRecoveryEntry(auth,entryMode,loginMessage,entryIcon,enabled){
 const form=$('cloudLoginForm'),primary=$('cloudEmail'),submit=form.querySelector('.entry-submit');
 submit.insertAdjacentHTML('beforebegin',`
  <label for="backupEmail" hidden>Email alternativo confirmado</label>
  <div class="entry-field" hidden>${entryIcon('email')}<input type="email" id="backupEmail" maxlength="254" autocomplete="off" required disabled></div>
  <label for="backupCode" hidden>Código recebido no email alternativo</label>
  <div class="entry-field" hidden>${entryIcon('lock')}<input id="backupCode" ${digits} required disabled></div>
  <label for="backupNew" hidden>Nova palavra-passe</label>
  <div class="entry-field" hidden>${entryIcon('lock')}<input id="backupNew" type="password" autocomplete="new-password" minlength="8" placeholder="Pelo menos 8 caracteres" required disabled></div>
  <label for="backupRepeat" hidden>Repete a nova palavra-passe</label>
  <div class="entry-field" hidden>${entryIcon('lock')}<input id="backupRepeat" type="password" autocomplete="new-password" minlength="8" required disabled></div>`);
 submit.insertAdjacentHTML('afterend','<button type="button" id="backupChoice" hidden>Usar email alternativo</button>');
 const toggle=$('backupChoice'),alternate=$('backupEmail'),code=$('backupCode'),secret=$('backupNew'),repeat=$('backupRepeat');
 let stage='',pair,oobCode;
 function render(next,focus=true){
  stage=next;
  if(!stage || stage==='primary' || stage==='request'){
   oobCode=pair=null;
   code.value=secret.value=repeat.value='';
   if(stage!=='request')alternate.value='';
  }
  const initial=stage==='primary',backup=stage==='request',check=stage==='verify',update=stage==='reset';
  toggle.hidden=!stage;
  toggle.textContent=initial?'Usar email alternativo':check?'Rever emails ou pedir novo código':'Usar email principal';
  for(const [input,show] of [[primary,!check && !update],[alternate,backup],[code,check],[secret,update],[repeat,update]]){
   input.parentElement.hidden=input.labels[0].hidden=input.disabled=!show;
  }
  primary.labels[0].textContent=stage?'Email principal':'Email';
  if(!stage)return;
  const [hint,label]={
   primary:['Indica o email da tua conta para receberes uma ligação de recuperação.','Enviar email de recuperação'],
   request:['Indica o email da tua conta e o segundo endereço que confirmaste no perfil.','Enviar código'],
   verify:['Se os endereços corresponderem à mesma conta, vais receber um código de 8 dígitos. É válido por 10 minutos.','Confirmar código'],
   reset:['Escolhe uma nova palavra-passe para entrares com o email principal.','Guardar palavra-passe']
  }[stage];
  $('entryHint').textContent=hint;
  submit.querySelector('span').textContent=label;
  loginMessage('');
  if(focus)(check?code:update?secret:backup && primary.value?alternate:primary).focus();
 }
 toggle.onclick=()=>{
  if(form.hasAttribute('aria-busy'))return;
  if(stage==='primary' && !enabled){loginMessage(noService);return;}
  render(stage==='primary' || stage==='verify'?'request':'primary');
 };
 async function run(){
  toggle.disabled=alternate.readOnly=code.readOnly=secret.readOnly=repeat.readOnly=true;
  try{
   if(stage==='request'){
    pair={email:primary.value.trim(),alternate:alternate.value.trim()};
    await postRecovery('request',pair);
    render('verify');
   }else if(stage==='verify'){
    const response=await postRecovery('verify',{...pair,code:code.value});
    oobCode=response.oobCode;code.value='';
    render('reset');
   }else if(stage==='reset'){
    if(secret.value!==repeat.value){loginMessage('As palavras-passe têm de ser iguais.');repeat.select();return;}
    await confirmPasswordReset(auth,oobCode,secret.value);
    entryMode(false);
    loginMessage('Palavra-passe actualizada. Entra com o email principal.',true);
    $('cloudPassword').focus();
   }
  }catch(error){
   if(error.code==='auth/weak-password' || error.code==='auth/password-does-not-meet-requirements')loginMessage('Escolhe uma palavra-passe mais forte.');
   else if(error.code==='auth/expired-action-code' || error.code==='auth/invalid-action-code'){
    render('request');loginMessage('A ligação expirou. Pede um novo código.');
   }else loginMessage(error.code?'Não foi possível guardar a palavra-passe. Tenta novamente.':error.message);
  }finally{toggle.disabled=alternate.readOnly=code.readOnly=secret.readOnly=repeat.readOnly=false;}
 }
 return {show:recovery=>render(recovery?'primary':'',false),active:()=>stage && stage!=='primary',run};
}
