import assert from 'node:assert/strict';
import test from 'node:test';
import {checkedDesign,defaultDesign,designFields,accentColors,luminance} from '../web/design.mjs';

test('O tema antigo continua válido e textos sem alteração não ficam fixados na configuração',()=>{
 const legacy={palette:'ocean',mark:'bag',revision:4};
 assert.deepEqual(checkedDesign(legacy),{...defaultDesign,...legacy});
 const saved=checkedDesign({...legacy,accent:'#2b7D4F',text:{overview:'   Negócio  ',home:'Resumo',vHorario:'Faixa horária'}});
 assert.deepEqual(saved.text,{overview:'Negócio',vHorario:'Faixa horária'});
 assert.equal(saved.accent,'#2b7d4f');
 assert.equal(Object.values(designFields).filter(([group])=>group==='fields').length,14);
});

test('O editor permite só campos, cores e selecções definidos pelo painel',()=>{
 for(const change of [
  {accent:'url(https://example.org)'},{accent:'#bad'},{accent:'#FFF00Z'},
  {palette:'constructor'},{mark:'unknown'},{typeface:'Inter'},{corners:'50%'},
  {script:true},{revision:1.5},{revision:-1},{text:null},{text:[]},
  {text:{support:'x'}},{text:{vLocal:['x']}},{text:{vHorario:'<a>loja</a>'}},
  {text:{home:'a'.repeat(15)}},{text:{products:'pedidos'}},{text:{vLocal:'   '}},
  {text:{vHorario:'Data'}},{text:{name:'Nome\ntexto'}},{text:{name:'texto\u202eoculto'}},
  {text:JSON.parse('{"__proto__":"x"}')}
 ])assert.throws(()=>checkedDesign({...defaultDesign,...change}),{status:400});
});

test('Cores muito claras e muito escuras mantêm contraste no texto e nos botões',()=>{
 for(const hex of ['#ffffff','#000000','#ff0000','#0000ff','#00ff00','#aafdaa','#c0c0c0','#ff8763']){
  const colors=accentColors(hex);
  const contrast=(a,b)=>(luminance(a)+.05)/(luminance(b)+.05);
  assert(contrast('#ffffff',colors.light)>=4.5);
  assert(contrast(colors.dark,'#151515')>=4.5);
  assert(contrast(colors.bright,colors.rail)>=4.5);
 }
 assert.deepEqual(accentColors('bad'),{});
});

test('Repor o tema recupera os rótulos e os exemplos originais sem destruir ícones',async t=>{
 const {brandPanel}=await import('../web/brand.mjs');
 const icon={nodeType:1};
 const label={nodeType:3,textContent:'Contacto original'};
 const input={placeholder:'Exemplo original'};
 const heading={childNodes:[icon,label]};
 const targets=new Map([[designFields.vContacto[2],[heading]],[designFields.vContactoHint[2],[input]]]);
 const originalDocument=globalThis.document,originalNode=globalThis.Node;
 t.after(()=>{
  if(originalDocument)globalThis.document=originalDocument;else delete globalThis.document;
  if(originalNode)globalThis.Node=originalNode;else delete globalThis.Node;
 });
 globalThis.Node={TEXT_NODE:3};
 globalThis.document={documentElement:{dataset:{},toggleAttribute(){}},querySelectorAll:key=>targets.get(key) || []};
 brandPanel({...defaultDesign,text:{vContacto:'Nome e número',vContactoHint:'Exemplo alterado'}});
 assert.equal(label.textContent,'Nome e número');
 assert.equal(input.placeholder,'Exemplo alterado');
 brandPanel(defaultDesign);
 assert.equal(heading.childNodes[0],icon);
 assert.equal(label.textContent,'Contacto original');
 assert.equal(input.placeholder,'Exemplo original');
});
