import {infoButton} from './info.mjs';
let deferred=null,refresh=()=>{};
const installed=()=>window.matchMedia('(display-mode: standalone)').matches || navigator.standalone===true;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferred=event;refresh();});
window.addEventListener('appinstalled',()=>{deferred=null;refresh();});
export function initInstallationUi(parent){
 const card=document.createElement('section');
 card.className='install-card';
 card.innerHTML=`<div class="mini-heading"><h3>Aplicação</h3></div>
 <button type="button" class="btn-ghost" id="installApp" aria-controls="installInstructions">Instalar</button>
 <p id="installStatus" role="status"></p>
 <details id="installInstructions" hidden>
  <summary>Instalação manual</summary>
  <p>No Android, abre o painel no Chrome. No menu ⋮, escolhe “Instalar aplicação” ou “Adicionar ao ecrã inicial”.</p>
  <p>No iPhone, abre no Safari, toca em Partilhar e escolhe “Adicionar ao ecrã principal”.</p>
  <p>No computador, procura o ícone de instalação na barra de endereço.</p>
 </details>`;
 card.querySelector('.mini-heading').append(infoButton('Aplicação','Instala o painel no ecrã inicial do telemóvel ou no computador. Manténs a mesma conta e os mesmos dados. Precisas de internet para consultar e guardar alterações.'));
 parent.querySelector('.account-identity').after(card);
 const button=card.querySelector('#installApp'),status=card.querySelector('#installStatus'),instructions=card.querySelector('details');
 const manual=show=>{
  instructions.hidden=!show;
  instructions.open=show;
  button.setAttribute('aria-expanded',String(show));
 };
 refresh=()=>{
  card.hidden=installed();
  button.textContent=deferred?'Instalar':'Como instalar';
  manual(false);
 };
 button.onclick=async()=>{
  if(!deferred){manual(!instructions.open);return;}
  const event=deferred;
  deferred=null;button.disabled=true;
  try{
   await event.prompt();
   const choice=await event.userChoice;
   refresh();
   status.textContent=choice.outcome==='accepted'?'Segue as instruções do navegador.':'Podes instalar mais tarde.';
  }catch{refresh();manual(true);status.textContent='Segue as instruções abaixo.';}
  finally{button.disabled=false;}
 };
 window.matchMedia('(display-mode: standalone)').addEventListener('change',refresh);
 refresh();
}
