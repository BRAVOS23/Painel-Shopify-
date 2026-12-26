// Uma só ajuda de cada vez, também dentro dos diálogos de conta e de produto.
let active;
export function infoButton(label,description){
 const button=document.createElement('button');
 button.type='button';
 button.className='info-button';
 button.setAttribute('aria-label','Informação sobre '+label);
 button.setAttribute('aria-expanded','false');
 button.setAttribute('aria-haspopup','dialog');
 button.innerHTML='<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9.5"/><path stroke-linecap="round" d="M12 11v5"/><circle cx="12" cy="7.8" r="1.2" fill="currentColor" stroke="none"/></svg>';
 button.addEventListener('click',event=>{
  event.preventDefault();
  event.stopPropagation();
  if(active?.button===button){active.close(true);return;}
  active?.close();
  showInfo(button,label,typeof description==='function'?description():description);
 });
 return button;
}

function showInfo(button,label,description){
 const dialog=button.closest('dialog');
 const box=document.createElement('div');
 box.id='panelInfo';
 box.setAttribute('role','dialog');
 box.setAttribute('aria-labelledby','panelInfoLabel');
 box.setAttribute('aria-describedby','panelInfoText');
 box.innerHTML='<div><strong id="panelInfoLabel"></strong><button type="button" aria-label="Fechar informação">×</button></div><p id="panelInfoText"></p>';
 box.querySelector('strong').textContent=label;
 box.querySelector('p').textContent=description;
 const dismiss=box.querySelector('button');
 // O conteúdo de um modal precisa de ficar dentro dele para receber o foco.
 // A camada nativa evita que um painel com scroll corte o texto.
 if(box.showPopover)box.setAttribute('popover','manual');
 (dialog || document.body).append(box);
 box.showPopover?.();
 button.setAttribute('aria-expanded','true');
 button.setAttribute('aria-controls',box.id);
 active={button,close};
 const events=new AbortController(),options={capture:true,signal:events.signal};
 function close(restoreFocus=false){
  events.abort();
  observer.disconnect();
  box.remove();
  button.removeAttribute('aria-controls');
  button.setAttribute('aria-expanded','false');
  active=null;
  if(restoreFocus && button.isConnected)button.focus({preventScroll:true});
 }
 function outside(event){
  if(!button.contains(event.target) && !box.contains(event.target))close();
 }
 const observer=new IntersectionObserver(([entry])=>{if(!entry.isIntersecting && !events.signal.aborted)close();});
 observer.observe(button);
 dismiss.onclick=()=>close(true);
 dialog?.addEventListener('close',()=>close(),options);
 for(const type of ['click','pointerdown','focusin'])document.addEventListener(type,outside,options);
 document.addEventListener('keydown',event=>{
  // O botão Fechar fica no fim do diálogo. Ao sair com Tab, retoma a
  // sequência dos campos a partir do ícone que abriu a ajuda.
  if(event.key==='Tab' && event.target===dismiss){close(true);return;}
  if(event.key!=='Escape')return;
  event.preventDefault();
  event.stopPropagation();
  close(true);
 },options);
 const place=()=>position(box,button);
 window.addEventListener('resize',place,options);
 window.addEventListener('scroll',place,options);
 window.visualViewport?.addEventListener('resize',place,options);
 window.visualViewport?.addEventListener('scroll',place,options);
 place();
 dismiss.focus({preventScroll:true});
}

function position(box,button){
 const viewport=window.visualViewport;
 const x=viewport?.offsetLeft || 0,y=viewport?.offsetTop || 0;
 const width=viewport?.width || document.documentElement.clientWidth;
 const height=viewport?.height || document.documentElement.clientHeight;
 const edge=12,gap=4,rect=button.getBoundingClientRect();
 box.style.maxWidth=Math.max(0,width-edge*2)+'px';
 const below=y+height-rect.bottom-edge-gap,above=rect.top-y-edge-gap;
 box.style.maxHeight=Math.min(height-edge*2,Math.max(132,below,above))+'px';
 const left=rect.left+(rect.width-box.offsetWidth)/2;
 const top=box.offsetHeight<=below || below>=above?rect.bottom+gap:rect.top-gap-box.offsetHeight;
 box.style.left=Math.round(Math.max(x+edge,Math.min(left,x+width-box.offsetWidth-edge)))+'px';
 box.style.top=Math.round(Math.max(y+edge,Math.min(top,y+height-box.offsetHeight-edge)))+'px';
}
