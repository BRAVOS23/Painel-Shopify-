import test from 'node:test';
import assert from 'node:assert/strict';
import {recoveryMailer,emailAddress} from '../server/recovery-mail.mjs';
const env={BREVO_API_KEY:'local-key',RECOVERY_FROM_EMAIL:'support@example.test'};

test('o serviço de códigos requer remetente e chave e está desligado nos emuladores',()=>{
 for(const e of [{},{...env,BREVO_API_KEY:''},{...env,RECOVERY_FROM_EMAIL:'inválido'},{...env,USE_FIREBASE_EMULATORS:'true'}])assert.equal(recoveryMailer(e),null);
 for(const value of ['Nome <email@example.test>','um@dominio','a@b.test\r\nreply@example.test',42,'x'.repeat(254)+'@example.test'])assert.equal(emailAddress(value),'');
});

test('cada código só vai para o destinatário acordado e nenhuma credencial vai no corpo',async()=>{
 let body;
 const mail=recoveryMailer(env,async(url,options)=>{
  assert.equal(url,'https://api.brevo.com/v3/smtp/email');
  assert.equal(options.headers['api-key'],env.BREVO_API_KEY);
  assert.equal(options.redirect,'error');
  assert(!options.body.includes(env.BREVO_API_KEY));
  body=JSON.parse(options.body);
  return new Response('',{status:201});
 });
 for(const purpose of ['setup','reset']){
  await mail.send('reserva@example.test','41560237',purpose);
  assert.deepEqual(body.to,[{email:'reserva@example.test'}]);
  assert.equal(body.sender.email,env.RECOVERY_FROM_EMAIL);
  assert.match(body.subject,purpose==='setup'?/Confirmar/:/Recuperar/);
  assert.match(body.textContent,/41560237/);
  assert.match(body.textContent,/10 minutos/);
 }
 const rejected=recoveryMailer(env,async()=>new Response('sensitive',{status:403}));
 await assert.rejects(rejected.send('reserva@example.test','12345678','reset'),{message:'Envio de email indisponível.'});
});
