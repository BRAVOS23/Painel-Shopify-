const $=id=>document.getElementById(id);
const icon=path=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
const side=192;

// Resample locally so the original file and its EXIF metadata never leave the device.
async function readImage(file){
 if(file.size>5*1024*1024)throw new Error('Escolhe uma foto até 5 MB.');
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const starts=(...signature)=>signature.every((byte,index)=>bytes[index]===byte);
 if(!starts(0xff,0xd8,0xff) && !starts(137,80,78,71,13,10,26,10) &&
   !(starts(82,73,70,70) && String.fromCharCode(...bytes.slice(8))==='WEBP'))
  throw new Error('Escolhe uma imagem em JPG, PNG ou WebP.');
 const image=new Image(),url=URL.createObjectURL(file);
 try{
  image.src=url;
  await image.decode();
 }catch{throw new Error('Não consegui abrir esta foto. Escolhe outra.');}
 finally{URL.revokeObjectURL(url);}
 if(image.naturalWidth*image.naturalHeight>25000000)throw new Error('A resolução da foto é demasiado alta. Escolhe uma imagem mais pequena.');
 return image;
}

export function initProfile({request,recover}){
 const identity=document.querySelector('.account-identity');
 const email=$('cloudIdentity');
 identity.querySelector('strong').remove();
 identity.insertAdjacentHTML('afterbegin',`
  <div id="profileHeader">
   <div id="profileAvatar" aria-hidden="true"><span id="profileInitial"></span><img id="profilePhoto" alt="" hidden></div>
   <div><strong id="profileName">A minha conta</strong>
    <div id="profileControls">
     <input id="profileFile" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Fotografia de perfil" hidden>
     <button id="profileChoose" type="button" class="profile-link" title="JPG, PNG ou WebP até 5 MB">
      ${icon('M4 6h3l2-3h6l2 3h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0')}
      <span>Adicionar foto</span>
     </button>
     <button id="profileRemove" type="button" class="profile-link" hidden>Remover</button>
    </div>
   </div>
  </div>
  <div id="profileEdit" hidden>
   <canvas id="profilePreview" width="192" height="192" role="img" aria-label="Pré-visualização da tua foto"></canvas>
   <div><strong id="profileEditTitle"></strong><p id="profileEditHint"></p></div>
   <label id="cropField">Ajustar enquadramento<input id="profileCrop" type="range" min="0" max="100" value="50"></label>
   <div class="cloud-actions"><button type="button" class="btn-primary" id="profileSave"></button><button type="button" class="btn-ghost" id="profileCancel">Cancelar</button></div>
  </div>
  <p id="profileStatus" role="status"></p>
  <details id="profileRecovery">
   <summary>${icon('M5 10h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2M7 10V7a5 5 0 0 1 10 0v3m-5 4v3')} Recuperar acesso por email ${icon('M6 9l6 6 6-6')}</summary>
   <p>Envia uma ligação para <span id="recoveryAddress"></span> e escolhe uma nova palavra-passe.</p>
   <button id="profileReset" type="button" class="btn-ghost">Enviar email de recuperação</button>
   <p id="recoveryStatus" role="status"></p>
  </details>`);
 $('profileName').after(email);
 const mini=new Image();
 mini.className='account-miniature';
 mini.hidden=true;
 mini.alt='';
 $('accountMenuButton').prepend(mini);
 const file=$('profileFile'),edit=$('profileEdit'),choose=$('profileChoose'),remove=$('profileRemove');
 const crop=$('profileCrop'),canvas=$('profilePreview'),context=canvas.getContext('2d',{alpha:false});
 const save=$('profileSave'),cancel=$('profileCancel'),status=$('profileStatus');
 const resetLink=$('profileReset'),recoveryStatus=$('recoveryStatus');
 let generation=0,selection=0,account,revision=0,source,loading=false,saving=false;
 function message(text,error=false){
  status.textContent=text;
  status.dataset.state=error?'error':'ok';
 }
 function controls(){
  $('profileControls').hidden=!account?.access.canWrite || !edit.hidden;
  choose.disabled=remove.disabled=loading || saving;
  save.disabled=cancel.disabled=crop.disabled=saving;
 }
 function display(photo){
  for(const image of [mini,$('profilePhoto')]){
   image.hidden=!photo;
   if(photo)image.src=photo;else image.removeAttribute('src');
  }
  $('profileInitial').hidden=Boolean(photo);
  remove.hidden=!photo;
  choose.querySelector('span').textContent=photo?'Trocar foto':'Adicionar foto';
 }
 function discard(){
  selection++;
  source=null;
  file.value='';
  context?.clearRect(0,0,side,side);
  edit.hidden=true;
  controls();
 }
 function draw(){
  const w=source.naturalWidth,h=source.naturalHeight,size=Math.min(w,h),position=Number(crop.value)/100;
  context.fillStyle='white';
  context.fillRect(0,0,side,side);
  context.imageSmoothingQuality='high';
  context.drawImage(source,(w-size)*position,(h-size)*position,size,size,0,0,side,side);
 }
 function start(image){
  source=image;
  crop.value='50';
  canvas.hidden=!image;
  $('cropField').hidden=!image || image.naturalHeight===image.naturalWidth;
  if(image)draw();
  $('profileEditTitle').textContent=image?'Pré-visualização':'Remover a foto de perfil?';
  $('profileEditHint').textContent=image?'Só esta versão reduzida fica guardada na tua conta.':'A foto será removida em todos os teus dispositivos.';
  save.textContent=image?'Guardar foto':'Remover foto';
  message('');
  edit.hidden=false;
  controls();
  ($('cropField').hidden?save:crop).focus();
 }
 crop.oninput=draw;
 choose.onclick=()=>file.click();
 remove.onclick=()=>start(null);
 cancel.onclick=()=>{discard();message('');choose.focus();};
 file.onchange=async()=>{
  const selected=file.files[0];
  if(!selected)return;
  if(!context){message('Este navegador não permite preparar a foto. Usa outro navegador.',true);return;}
  file.value='';
  const ticket=++selection;
  message('A preparar a foto…');
  choose.disabled=remove.disabled=true;
  try{
   const image=await readImage(selected);
   if(ticket===selection)start(image);
  }catch(error){if(ticket===selection){message(error.message,true);controls();}}
 };
 save.onclick=async()=>{
  if(saving || edit.hidden || !account?.access.canWrite)return;
  const ticket=generation;
  saving=true;
  controls();
  message('A guardar…');
  try{
   const photo=source?canvas.toDataURL('image/jpeg',.84):null;
   const result=await request('/account/photo',{method:'POST',body:JSON.stringify({photo,revision})});
   if(ticket!==generation)return;
   revision=result.revision;
   display(photo);
   discard();
   message(photo?'Foto guardada.':'Foto removida.');
  }catch(error){if(ticket===generation)message(error.message,true);}
  finally{if(ticket===generation){saving=false;controls();if(edit.hidden && $('accountDialog').open)choose.focus({preventScroll:true});}}
 };
 $('accountDialog').addEventListener('close',()=>{
  $('profileRecovery').open=false;
  if(!saving){discard();message('');}
 });
 resetLink.onclick=async()=>{
  if(!account || resetLink.disabled)return;
  const ticket=generation;
  resetLink.disabled=true;
  recoveryStatus.dataset.state='ok';
  recoveryStatus.textContent='A enviar…';
  try{
   const result=await recover(account.email);
   if(ticket===generation)recoveryStatus.textContent=result;
  }catch(error){if(ticket===generation){recoveryStatus.textContent=error.message;recoveryStatus.dataset.state='error';}}
  finally{if(ticket===generation)resetLink.disabled=false;}
 };
 function reset(){
  generation++;
  account=null;
  loading=saving=false;
  resetLink.disabled=false;
  $('profileRecovery').open=false;
  recoveryStatus.textContent=email.textContent=$('profileInitial').textContent=$('recoveryAddress').textContent='';
  message('');
  discard();
  display(null);
 }
 async function load(value){
  account=value;
  const ticket=generation;
  revision=value.photoRevision || 0;
  $('profileInitial').textContent=value.email?.[0]?.toUpperCase() || '•';
  $('recoveryAddress').textContent=value.email;
  loading=Boolean(value.hasPhoto);
  controls();
  if(!loading)return;
  try{
   const saved=await request('/account/photo');
   if(ticket!==generation)return;
   revision=saved.revision;
   display(saved.photo);
  }catch{if(ticket===generation)message('Não foi possível carregar a foto. Actualiza a página para tentar novamente.',true);}
  finally{if(ticket===generation){loading=false;controls();}}
 }
 return {reset,load};
}
