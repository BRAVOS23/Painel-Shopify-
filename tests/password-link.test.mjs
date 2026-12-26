import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {passwordLink} from '../server/password-link.mjs';
import {createGoogle} from '../worker/google.mjs';

const projectId='unit-recovery';
const owner={uid:'owner',email:'shop@example.test',emailVerified:true,disabled:false};
const link='https://unit-recovery.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=sample-code-12345678&apiKey=public';
const request=auth=>passwordLink(auth,owner.uid,owner.email);
const generic=error=>error.status===503 && error.message==='Não foi possível criar a ligação de recuperação.';

test('a recuperação só aceita o titular original, verificado e activo antes e depois da emissão',async()=>{
 for(const change of [{uid:'another'},{email:'another@example.test'},{emailVerified:false},{disabled:true}]){
  for(const failedLookup of [1,2]){
   let lookups=0,requests=0;
   const auth={projectId,
    async getUser(){return ++lookups===failedLookup?{...owner,...change}:owner;},
    async generatePasswordResetLink(){requests++;return link;}
   };
   await assert.rejects(request(auth),generic);
   assert.equal(requests,failedLookup-1);
  }
 }
});

test('ligações inválidas e erros do fornecedor não divulgam dados ou códigos',async()=>{
 const auth={projectId,getUser:async()=>owner};
 for(const bad of [
  undefined,'invalid',link.replace('https:','http:'),link.replace(projectId,'another'),
  link.replace('resetPassword','verifyEmail'),link.replace('sample-code-12345678',''),
  link+'&oobCode=duplicate',link+'&continueUrl=https://other.example',link.replace('/__/auth/action','/elsewhere'),
  'http://127.0.0.1:9099/emulator/action?'+new URL(link).searchParams
 ]){
  await assert.rejects(request({...auth,generatePasswordResetLink:async()=>bad}),generic);
 }
 await assert.rejects(request({...auth,generatePasswordResetLink:async()=>{throw new Error(link+owner.email);}}),generic);
});

test('Worker consulta o UID e pede só a ligação, sem enviar ao email principal nem reutilizar o token Firestore',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'}});
 const env={FIREBASE_PROJECT_ID:projectId,FIREBASE_SERVICE_ACCOUNT:JSON.stringify({
  type:'service_account',project_id:projectId,client_email:'test@unit-recovery.iam.gserviceaccount.com',
  private_key:privateKey,private_key_id:'test-key'
 })};
 const scopes=[],requests=[];
 const google=createGoogle(env,async(url,options)=>{
  if(url==='https://oauth2.googleapis.com/token'){
   const body=options.body.get('assertion').split('.')[1];
   const {scope}=JSON.parse(Buffer.from(body,'base64url'));
   scopes.push(scope);
   return Response.json({access_token:'token-'+scopes.length,expires_in:3600});
  }
  requests.push([url,options.headers.Authorization,JSON.parse(options.body)]);
  if(url.endsWith(':lookup'))return Response.json({users:[{localId:owner.uid,email:owner.email,emailVerified:true}]});
  return Response.json({oobLink:link,email:owner.email});
 });
 assert.equal(await google.accessToken(),'token-1');
 assert.equal(await passwordLink(google,owner.uid,owner.email.toUpperCase()),link);
 assert.equal(await google.accessToken(),'token-1');
 assert.deepEqual(scopes,['https://www.googleapis.com/auth/datastore','https://www.googleapis.com/auth/cloud-platform']);
 const base='https://identitytoolkit.googleapis.com/v1/projects/unit-recovery/accounts:';
 const lookup=[base+'lookup','Bearer token-2',{localId:[owner.uid]}];
 assert.deepEqual(requests,[lookup,[base+'sendOobCode','Bearer token-2',{
  requestType:'PASSWORD_RESET',email:owner.email,returnOobLink:true
 }],lookup]);
});

test('Worker recusa respostas de outro titular ou recusas do Firebase',async()=>{
 const env={FIREBASE_PROJECT_ID:'demo-test',USE_FIREBASE_EMULATORS:'true'};
 for(const failure of ['lookup','wrong-email','forbidden']){
  const adapter=createGoogle(env,async url=>{
   if(failure==='forbidden')return Response.json({message:owner.email},{status:403});
   if(url.endsWith(':lookup'))return Response.json({users:[{localId:failure==='lookup'?'wrong':owner.uid,email:owner.email,emailVerified:true}]});
   return Response.json({email:'different@example.test',oobLink:'http://127.0.0.1:9099/emulator/action?'+new URL(link).searchParams});
  });
  await assert.rejects(request(adapter),generic);
 }
});
