// Private encrypted document storage. HTTP authorization is enforced by server-documents.mjs; never serve this directory statically.
import {mkdirSync,writeFileSync,readFileSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createCipheriv,createDecipheriv,randomBytes,randomUUID,createHash} from 'node:crypto';
const error=c=>{throw Error(c);};
export class DocumentVault{
 constructor(root,{key,scan,canRead=()=>false}={}){if(!Buffer.isBuffer(key)||key.length!==32)error('vault-key-required');this.root=resolve(root);mkdirSync(this.root,{recursive:true,mode:0o700});this.key=key;this.scan=scan;this.canRead=canRead;this.db=new DatabaseSync(resolve(this.root,'metadata.sqlite'));this.db.exec('CREATE TABLE IF NOT EXISTS documents(id TEXT PRIMARY KEY,owner TEXT,name TEXT,mime TEXT,size INTEGER,digest TEXT,status TEXT);');}
 async put(actor,{name,bytes}){
  if(!actor?.id)error('authentication-required');if(!Buffer.isBuffer(bytes)||bytes.length<1||bytes.length>5242880)error('document-size');if(typeof name!=='string'||!name.trim()||name.length>120||/[\\/]/.test(name))error('document-name');
  const ext=name.split('.').at(-1).toLowerCase();let mime;if(bytes.subarray(0,5).toString()==='%PDF-')mime='application/pdf';else if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))mime='image/png';else if(bytes.subarray(0,3).equals(Buffer.from([255,216,255])))mime='image/jpeg';
  if(!mime||({pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg'}[ext]!==mime))error('document-type');
  const id=randomUUID(),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',this.key,iv),digest=createHash('sha256').update(bytes).digest('hex');cipher.setAAD(Buffer.from(id+':'+actor.id));
  const encrypted=Buffer.concat([iv,cipher.update(bytes),cipher.final(),cipher.getAuthTag()]);
  let status='quarantined';if(this.scan){try{const result=await this.scan({bytes:Buffer.from(bytes),mime,digest});if(result==='clean')status='clean';else if(result==='infected')status='rejected';}catch{status='quarantined';}}
  this.db.exec('BEGIN IMMEDIATE');try{const size=this.db.prepare("SELECT COALESCE(SUM(size),0) n FROM documents WHERE owner=? AND status!='deleted'").get(actor.id).n;if(size+bytes.length>20971520)error('document-quota');writeFileSync(resolve(this.root,id+'.bin'),encrypted,{flag:'wx',mode:0o600});this.db.prepare('INSERT INTO documents VALUES(?,?,?,?,?,?,?)').run(id,actor.id,name,mime,bytes.length,digest,status);this.db.exec('COMMIT');}catch(e){this.db.exec('ROLLBACK');try{unlinkSync(resolve(this.root,id+'.bin'));}catch{}throw e;}
  return {id,name,mime,size:bytes.length,status,digest};
 }
 list(actor){if(!actor?.id)error('authentication-required');return this.db.prepare("SELECT id,name,mime,size,digest,status FROM documents WHERE owner=? AND status!='deleted'").all(actor.id);}
 async rescan(actor,id){const row=this.db.prepare('SELECT * FROM documents WHERE id=?').get(id);if(!actor?.id||!row||row.owner!==actor.id||row.status==='deleted')error('not-found');const data=readFileSync(resolve(this.root,row.id+'.bin')),dec=createDecipheriv('aes-256-gcm',this.key,data.subarray(0,12));dec.setAAD(Buffer.from(row.id+':'+row.owner));dec.setAuthTag(data.subarray(-16));const bytes=Buffer.concat([dec.update(data.subarray(12,-16)),dec.final()]);if(createHash('sha256').update(bytes).digest('hex')!==row.digest)error('digest-mismatch');let status='quarantined';try{const result=await this.scan?.({bytes,mime:row.mime,digest:row.digest});if(result==='clean')status='clean';else if(result==='infected')status='rejected';}catch{}this.db.prepare('UPDATE documents SET status=? WHERE id=?').run(status,id);return {...row,status};}
 get(actor,id){const row=this.db.prepare('SELECT * FROM documents WHERE id=?').get(id);if(!actor?.id||!row||(row.owner!==actor.id&&actor.role!=='admin'&&this.canRead(actor,{id:row.id,owner:row.owner})!==true))error('not-found');if(row.status!=='clean')error('document-not-cleared');const data=readFileSync(resolve(this.root,row.id+'.bin')),dec=createDecipheriv('aes-256-gcm',this.key,data.subarray(0,12));dec.setAAD(Buffer.from(row.id+':'+row.owner));dec.setAuthTag(data.subarray(-16));const bytes=Buffer.concat([dec.update(data.subarray(12,-16)),dec.final()]);if(createHash('sha256').update(bytes).digest('hex')!==row.digest)error('digest-mismatch');return {bytes,name:row.name,mime:row.mime};}
 remove(actor,id){const row=this.db.prepare('SELECT * FROM documents WHERE id=?').get(id);if(!actor?.id||!row||row.owner!==actor.id)error('not-found');try{unlinkSync(resolve(this.root,row.id+'.bin'));}catch(e){if(e.code!=='ENOENT')throw e;}this.db.prepare("UPDATE documents SET status='deleted' WHERE id=?").run(row.id);}
 close(){this.db.close();}
}
