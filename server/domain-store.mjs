// Deliberately not attached to server.mjs. HTTP/session integration is deferred.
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
 snapshot(){return JSON.parse(this.db.prepare('SELECT body FROM domain_state WHERE id=1').get().body);}
 view(actorId,clock){return view(this.snapshot(),actorId,clock);}
 command(actorId,command,{expectedRevision,clock=new Date().toISOString()}={}){
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const s=this.snapshot();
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
