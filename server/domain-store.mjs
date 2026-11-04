// SQLite business store. Trusted HTTP sessions are bound through business-api.mjs.
import {DatabaseSync} from 'node:sqlite';
import {execute,view,emptyState,DomainError} from '../dist/core/domain.mjs';
import {createHash} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
export class DomainStore {
 constructor(filename,{initialState=emptyState()}={}){
  if(filename!==':memory:')mkdirSync(dirname(filename),{recursive:true});
  this.db=new DatabaseSync(filename);this.db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS domain_state (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS domain_events (revision INTEGER PRIMARY KEY, body TEXT NOT NULL, digest TEXT NOT NULL, previous_digest TEXT NOT NULL);');
  this.db.prepare('INSERT OR IGNORE INTO domain_state VALUES(1,?,?)').run(initialState.revision,JSON.stringify(initialState));
 }
 enrollIdentity(identity,clock=new Date().toISOString()){
  if(!identity||typeof identity.id!=='string'||identity.id.length>100||typeof identity.name!=='string'||!['student','teacher','parent','provider','driver','owner','landlord','admin'].includes(identity.role))throw Error('invalid-trusted-identity');
  const enrolled=this.actor(identity.id);if(enrolled){if(enrolled.disabled)throw Error('account-disabled');return enrolled.id;}
  this.db.exec('BEGIN IMMEDIATE');try{const s=this.snapshot();const old=s.users.find(u=>u.id===identity.id);if(old){if(old.disabled)throw Error('account-disabled');this.db.exec('COMMIT');return old.id;}
   const u={id:identity.id,name:identity.name,role:identity.role,roles:[identity.role],adult:identity.role==='admin',disabled:false,identitySource:'server-session'};s.users.push(u);s.revision++;const event={id:s.revision+'-identity',revision:s.revision,actorId:u.id,action:'identity.enroll',entityId:u.id,at:clock};s.audit.push(event);
   const previous=this.db.prepare('SELECT digest FROM domain_events ORDER BY revision DESC LIMIT 1').get()?.digest||'',body=JSON.stringify(event),digest=createHash('sha256').update(previous+'\n'+body).digest('hex');this.db.prepare('INSERT INTO domain_events VALUES(?,?,?,?)').run(s.revision,body,digest,previous);this.db.prepare('UPDATE domain_state SET revision=?,body=? WHERE id=1').run(s.revision,JSON.stringify(s));this.db.exec('COMMIT');return u.id;
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 recordDocumentScan(documentId,{digest,status},clock=new Date().toISOString()){
  if(!['clean','quarantined','rejected'].includes(status))throw Error('invalid-scan-status');this.db.exec('BEGIN IMMEDIATE');try{const s=this.snapshot(),d=s.documents?.find(d=>d.id===documentId);if(!d||d.sha256!==digest||d.status==='deleted')throw Error('scan-document-mismatch');d.status=status==='clean'?'approved':status;d.scan={source:'server-antivirus',at:clock,status};s.revision++;const event={id:s.revision+'-scan',revision:s.revision,actorId:'system:scanner',action:'document.scan',entityId:d.id,at:clock};s.audit.push(event);const previous=this.db.prepare('SELECT digest FROM domain_events ORDER BY revision DESC LIMIT 1').get()?.digest||'',body=JSON.stringify(event),hash=createHash('sha256').update(previous+'\n'+body).digest('hex');this.db.prepare('INSERT INTO domain_events VALUES(?,?,?,?)').run(s.revision,body,hash,previous);this.db.prepare('UPDATE domain_state SET revision=?,body=? WHERE id=1').run(s.revision,JSON.stringify(s));this.db.exec('COMMIT');return {id:d.id,status:d.status};}catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 // Both authorization and projections use the same revision-checked read snapshot.
 // Checking SQLite on every call also observes commits by other connections.
 readSnapshot(){
  const revision=this.db.prepare('SELECT revision FROM domain_state WHERE id=1').get().revision;
  if(this.projectionSnapshot?.revision!==revision){
   const row=this.db.prepare('SELECT revision,body FROM domain_state WHERE id=1').get(),state=JSON.parse(row.body);
   this.projectionSnapshot={revision:row.revision,state,actors:new Map(state.users.map(u=>[u.id,u]))};
  }
  return this.projectionSnapshot;
 }
 revision(){return this.db.prepare('SELECT revision FROM domain_state WHERE id=1').get().revision;}
 actor(id){const actor=this.readSnapshot().actors.get(id);return actor?structuredClone(actor):null;}
 snapshot(){return JSON.parse(this.db.prepare('SELECT body FROM domain_state WHERE id=1').get().body);}
 view(actorId,clock){return view(this.readSnapshot().state,actorId,clock,{sharedSnapshot:true});}
 command(actorId,command,{expectedRevision,clock=new Date().toISOString()}={}){
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const s=this.readSnapshot().state;
   // execute clones its input; the cached authorization snapshot stays immutable.
   // Let identical retries succeed even if their old revision is supplied.
   const retry=s.idempotency.some(x=>x.actorId===actorId&&x.key===command.key);
   if(!retry&&(!Number.isSafeInteger(expectedRevision)||expectedRevision!==s.revision))throw new DomainError('revision-conflict');
   const out=execute(s,actorId,command,clock);
   if(!out.replayed){
    this.db.prepare('UPDATE domain_state SET revision=?,body=? WHERE id=1').run(out.state.revision,JSON.stringify(out.state));
    const previous=this.db.prepare('SELECT digest FROM domain_events ORDER BY revision DESC LIMIT 1').get()?.digest||'';
    let chain=previous;
    for(const event of out.state.audit.slice(s.audit.length)){
     const body=JSON.stringify(event),digest=createHash('sha256').update(chain+'\n'+body).digest('hex');
     this.db.prepare('INSERT INTO domain_events VALUES(?,?,?,?)').run(event.revision,body,digest,chain);chain=digest;
    }
   }
   this.db.exec('COMMIT');return {result:out.result,revision:out.state.revision,replayed:out.replayed};
  }catch(error){this.db.exec('ROLLBACK');throw error;}
 }
 verifyAudit(){let last='';for(const r of this.db.prepare('SELECT * FROM domain_events ORDER BY revision').all()){if(r.previous_digest!==last||createHash('sha256').update(last+'\n'+r.body).digest('hex')!==r.digest)return false;last=r.digest;}return true;}
 backup(destination){this.db.exec(`VACUUM INTO '${destination.replaceAll("'","''")}'`);}
 close(){this.db.close();}
}
