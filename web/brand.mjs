import {accentColors,checkedDesign,defaultDesign,designFields} from './design.mjs';
const marks={
 parcel:'<path d="M3 7 12 2l9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v4"/>',
 bars:'<path stroke-width="3.5" d="M5 19v-5m7 5V9m7 10V4"/>',
 bag:'<path d="M4 7h16l1 14H3L4 7zM9 10V6a3 3 0 0 1 6 0v4m-6 5 2 2 4-4"/>'
};
export function symbol(name='parcel'){
 return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+(marks[name] || marks.parcel)+'</svg>';
}
const originalLabels=new WeakMap();
export function brandPanel(settings){
 const design=checkedDesign(settings || defaultDesign);
 const root=document.documentElement;
 const {palette,mark,typeface,corners,accent,text}=design;
 Object.assign(root.dataset,{palette,typeface,corners});
 for(const node of document.querySelectorAll('.wrap .business-mark'))node.innerHTML=symbol(mark);
 root.toggleAttribute('data-accent',!!accent);
 for(const [name,value] of Object.entries(accentColors(accent)))root.style.setProperty('--accent-'+name,value);
 for(const [key,[group,,selector]] of Object.entries(designFields)){
  for(const node of document.querySelectorAll(selector)){
   // Preserva ícones e os textos de origem mesmo ao repor o tema na mesma sessão.
   const target=group==='hints'?node:[...node.childNodes].find(child=>child.nodeType===Node.TEXT_NODE && child.textContent.trim());
   if(!target)continue;
   const property=group==='hints'?'placeholder':'textContent';
   if(!originalLabels.has(target))originalLabels.set(target,target[property]);
   const next=text[key] ?? originalLabels.get(target);
   if(next!==target[property])target[property]=next;
  }
 }
}
export function compactCatalog(){
 const grid=document.getElementById('produtosGrid');
 const control=document.createElement('div');
 control.className='catalog-layout';
 control.innerHTML='<strong>Catálogo</strong><div role="group" aria-label="Apresentação do catálogo"><button type="button">Compacta</button><button type="button">Cartões</button></div>';
 grid.before(control);
 const [compact,cards]=control.querySelectorAll('button');
 function change(value){
  grid.classList.toggle('compact-catalog',value);
  compact.setAttribute('aria-pressed',String(value));
  cards.setAttribute('aria-pressed',String(!value));
  try{localStorage.setItem('catalog-layout',value?'compact':'cards');}catch{}
 }
 compact.onclick=()=>change(true);
 cards.onclick=()=>change(false);
 let small=true;
 try{small=localStorage.getItem('catalog-layout')!=='cards';}catch{}
 change(small);
}
