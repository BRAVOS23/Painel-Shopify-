import {Buffer} from 'node:buffer';
import {assertWritable} from './access.mjs';

// Keep the image out of the business document read by every authenticated request.
export const photoRef=business=>business.collection('profile').doc('photo');
const jpeg='data:image/jpeg;base64,';
const side=192;

// The browser sends one small JPEG, never an external URL or the original file.
export function validPortrait(value){
 if(typeof value!=='string' || value.length>jpeg.length+65536 || !value.startsWith(jpeg))return false;
 const raw=value.slice(jpeg.length),bytes=Buffer.from(raw,'base64');
 if(bytes.toString('base64')!==raw || bytes.length<32 ||
    bytes.readUInt16BE(0)!==0xffd8 || bytes.readUInt16BE(bytes.length-2)!==0xffd9)return false;
 let foundFrame=false;
 for(let offset=2;offset+4<bytes.length-2;){
  if(bytes[offset++]!==0xff)return false;
  const marker=bytes[offset++],length=bytes.readUInt16BE(offset);
  if(length<2 || offset+length>bytes.length-2)return false;
  if(marker===0xda)return foundFrame && length>=8 && offset+length<bytes.length-2;
  if(marker===0xc0 || marker===0xc2){
   if(foundFrame || length<11 || bytes[offset+2]!==8 ||
      bytes.readUInt16BE(offset+3)!==side || bytes.readUInt16BE(offset+5)!==side)return false;
   foundFrame=true;
  }else if(![0xc4,0xdb,0xdd,0xe0,0xe1,0xe2,0xee].includes(marker))return false;
  offset+=length;
 }
 return false;
}

export function installProfile(app,{store,config}){
 app.get('/api/account/photo',async(req,res)=>{
  const saved=(await photoRef(store.business(req.user.uid)).get()).data();
  res.json({photo:saved?.photo || null,revision:saved?.revision ?? req.business.photoRevision ?? 0});
 });
 app.post('/api/account/photo',async(req,res)=>{
  assertWritable(req.business,config);
  const {photo,revision}=req.body || {};
  if(!Number.isSafeInteger(revision) || revision<0 || Object.keys(req.body).length!==2 ||
     (photo!==null && !validPortrait(photo)))
   throw Object.assign(new Error('A foto não é válida. Escolhe outra imagem.'),{status:400});
  const ref=store.business(req.user.uid);
  await store.db.runTransaction(async tx=>{
   const account=(await tx.get(ref)).data();
   assertWritable(account,config);
   if((account.photoRevision || 0)!==revision)
    throw Object.assign(new Error('A foto mudou noutro dispositivo. Actualiza a página antes de voltar a guardar.'),{status:409});
   tx.update(ref,{hasPhoto:photo!==null,photoRevision:revision+1});
   if(photo===null)tx.delete(photoRef(ref));
   else tx.set(photoRef(ref),{photo,revision:revision+1});
  });
  res.json({revision:revision+1});
 });
}
