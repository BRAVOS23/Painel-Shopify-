import {createHash} from 'node:crypto';

// Only call with the UID from a verified Firebase session or a server-side account record.
// The fingerprint is a deployment setting, never an authentication credential.
export function ownerFingerprint(project,uid){
 return createHash('sha256').update(JSON.stringify(['platform-owner-v1',project,uid])).digest('hex');
}
export function isPlatformAdmin(config,uid){
 if(typeof uid!=='string' || !uid)return false;
 if(config.adminUids?.includes(uid))return true;
 return Boolean(!config.emulators && config.projectId && config.ownerFingerprint &&
  ownerFingerprint(config.projectId,uid)===config.ownerFingerprint);
}
