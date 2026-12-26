// Requer emuladores demo-painel já iniciados; não inicia serviços de produção.
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
const probe=createServer();await new Promise((resolve,reject)=>{probe.once('error',()=>reject(new Error('A porta 8787 já está ocupada. Para primeiro a tua sessão local.')));probe.listen(8787,'127.0.0.1',resolve);});await new Promise(resolve=>probe.close(resolve));
// Mantém o registo completo no job. Só publica a localização e a classe
// do erro na anotação, sem copiar mensagens, pedidos ou dados das sessões.
const run=(command,args)=>new Promise((resolve,reject)=>{
 const child=spawn(command,args,{stdio:['inherit','inherit','pipe']});
 let trace='';
 child.stderr.on('data',chunk=>{
  process.stderr.write(chunk);
  trace=(trace+chunk).slice(-32768);
 });
 child.once('error',reject);
 child.once('close',code=>{
  if(code===0)return resolve();
  const script=args.at(-1);
  if(process.env.GITHUB_ACTIONS==='true'){
   const places=[...trace.matchAll(/(tests\/[a-z0-9-]+\.(?:py|mjs))(?::|", line )(\d+)/gi)];
   const kind=trace.match(/\b(TimeoutError|AssertionError|TypeError|ReferenceError|SyntaxError|ValueError|KeyError|FAILED_PRECONDITION|PERMISSION_DENIED|ABORTED|UNAVAILABLE)\b/)?.[0] || 'erro';
   const file=places.findLast(m=>m[1].endsWith('.py')) || places[0];
   const target=file?' file='+file[1]+',line='+file[2]:'';
   console.log('::error'+target+'::Falhou '+script+' ('+kind+').');
  }
  reject(new Error(script+' terminou com '+code));
 });
});
for(const script of ['test:integration','test:commercial','test:recovery','test:delivery','test:meta-sync','test:browser','test:review','test:stock','test:import','test:profile','test:alternate-email','test:team'])await run('npm',['run',script]);
const worker=spawn(process.execPath,['scripts/wrangler.mjs','dev','--env','local','--port','8787','--test-scheduled'],{stdio:'inherit',detached:true});
try{let ready=false;for(let index=0;index<60;index++){if(worker.exitCode!==null)throw new Error('O Worker terminou antes de iniciar.');try{const response=await fetch('http://127.0.0.1:8787/api/health',{signal:AbortSignal.timeout(1000)});if(response.ok && (await response.json()).mode==='emulator'){ready=true;break;}}catch{}await new Promise(resolve=>setTimeout(resolve,1000));}if(!ready)throw new Error('Worker local não ficou disponível.');await run('npm',['run','test:worker']);await run('npm',['run','test:worker:crypto']);}finally{try{process.kill(-worker.pid,'SIGTERM');}catch{}}
