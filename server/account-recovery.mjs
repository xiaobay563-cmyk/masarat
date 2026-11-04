import {randomBytes,randomUUID,createHash,createCipheriv,createDecipheriv} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
export const normalizeEmail=v=>typeof v==='string'&&v.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(v.trim())?v.trim().toLowerCase():null;
// Tokens are hashed; only the encrypted delivery queue contains the link.
export class AccountRecovery {
 constructor(db,{key,origin,enabled=false,clock=()=>Date.now()}={}){
  this.db=db;this.key=key;this.origin=origin;this.clock=clock;this.enabled=enabled;
  if(enabled&&(!Buffer.isBuffer(key)||key.length!==32||new URL(origin).protocol!=='https:'))throw Error('recovery-configuration-invalid');
  db.exec(`CREATE TABLE IF NOT EXISTS verified_emails(user_id TEXT PRIMARY KEY,email TEXT NOT NULL,verified INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS account_links(digest TEXT PRIMARY KEY,user_id TEXT NOT NULL,email TEXT NOT NULL,purpose TEXT NOT NULL,expires INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE IF NOT EXISTS account_mail(id TEXT PRIMARY KEY,link_digest TEXT NOT NULL,sealed TEXT,status TEXT NOT NULL,attempts INTEGER NOT NULL,next_at INTEGER NOT NULL,lease TEXT,lease_until INTEGER NOT NULL,created INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS account_link_limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,until INTEGER NOT NULL);`);
 }
 encode(id,data){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',this.key,iv);c.setAAD(Buffer.from('masarat-mail-v1:'+id));const body=Buffer.concat([c.update(JSON.stringify(data)),c.final()]);return Buffer.concat([iv,c.getAuthTag(),body]).toString('base64');}
 decode(id,sealed){try{const b=Buffer.from(sealed,'base64'),c=createDecipheriv('aes-256-gcm',this.key,b.subarray(0,12));c.setAAD(Buffer.from('masarat-mail-v1:'+id));c.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([c.update(b.subarray(28)),c.final()]));}catch{throw Error('mail-unavailable');}}
 allow(key,max,window){const now=this.clock();this.db.prepare('DELETE FROM account_link_limits WHERE until<=?').run(now);const k=hash(key),row=this.db.prepare('SELECT * FROM account_link_limits WHERE key=?').get(k);if(row&&row.count>=max)return false;this.db.prepare('INSERT INTO account_link_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1').run(k,now+window);return true;}
 status(user){const u=this.db.prepare('SELECT email FROM users WHERE id=?').get(user),v=this.db.prepare('SELECT * FROM verified_emails WHERE user_id=?').get(user);return {available:this.enabled,email:u?.email,verified:!!u&&v?.email===u.email};}
 issue(user,purpose){const token=randomBytes(32).toString('hex'),digest=hash(token),id=randomUUID(),now=this.clock(),expires=now+900000;
  this.db.exec('BEGIN IMMEDIATE');try{
   this.db.prepare("UPDATE account_mail SET status='cancelled',sealed=NULL,lease=NULL WHERE link_digest IN (SELECT digest FROM account_links WHERE user_id=? AND purpose=?) AND status IN ('pending','sending','dead')").run(user.id,purpose);
   this.db.prepare('DELETE FROM account_links WHERE user_id=? AND purpose=?').run(user.id,purpose);
   this.db.prepare('INSERT INTO account_links VALUES(?,?,?,?,?,0)').run(digest,user.id,user.email,purpose,expires);
   const url=new URL('/server-recovery.html',this.origin);url.hash=new URLSearchParams({purpose,token}).toString();
   const data={to:user.email,purpose,url:url.href};
   this.db.prepare("INSERT INTO account_mail VALUES(?,?,?,'pending',0,?,NULL,0,?)").run(id,digest,this.encode(id,data),now,now);
   this.db.exec('COMMIT');return {accepted:true};
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 requestVerification(user){if(!this.enabled)throw Error('recovery-not-configured');if(!this.allow('verify:'+user,3,3600000))throw Error('try-later');const u=this.db.prepare('SELECT id,email FROM users WHERE id=?').get(user);if(!u||!normalizeEmail(u.email))throw Error('invalid-email');return this.issue(u,'verify');}
 requestReset(email,ip){if(!this.enabled)throw Error('recovery-not-configured');const e=normalizeEmail(email);if(!e)throw Error('invalid-email');const ipOk=this.allow('request-ip:'+ip,10,900000),emailOk=this.allow('request-email:'+e,3,3600000);if(!ipOk||!emailOk)return {accepted:true};const u=this.db.prepare('SELECT users.id,users.email FROM users JOIN verified_emails v ON v.user_id=users.id AND v.email=users.email WHERE users.email=?').get(e);if(u)this.issue(u,'reset');return {accepted:true};}
 link(token,purpose,user){if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw Error('link-invalid');const row=this.db.prepare('SELECT l.* FROM account_links l JOIN users u ON u.id=l.user_id AND u.email=l.email WHERE digest=? AND purpose=? AND used=0 AND expires>?').get(hash(token),purpose,this.clock());if(!row||user!==undefined&&row.user_id!==user)throw Error('link-invalid');return row;}
 invalidate(user){this.db.prepare('UPDATE account_links SET used=1 WHERE user_id=?').run(user);this.db.prepare("UPDATE account_mail SET sealed=NULL,status='cancelled',lease=NULL WHERE link_digest IN (SELECT digest FROM account_links WHERE user_id=?) AND status IN ('pending','sending','dead')").run(user);}
 verifyEmail(user,token){if(!this.enabled)throw Error('recovery-not-configured');this.db.exec('BEGIN IMMEDIATE');try{const row=this.link(token,'verify',user);this.db.prepare('INSERT OR REPLACE INTO verified_emails VALUES(?,?,?)').run(user,row.email,this.clock());this.db.prepare('UPDATE account_links SET used=1 WHERE digest=?').run(row.digest);this.db.prepare("UPDATE account_mail SET sealed=NULL,status='cancelled',lease=NULL WHERE link_digest=? AND status!='sent'").run(row.digest);this.db.prepare('INSERT INTO activity(user_id,action,at) VALUES(?,?,?)').run(user,'email-verified',new Date(this.clock()).toISOString());this.db.exec('COMMIT');return {verified:true};}catch(e){this.db.exec('ROLLBACK');throw e;}}
 reset(token,newPassword,makeHash,ip){if(!this.enabled)throw Error('recovery-not-configured');if(!this.allow('complete-ip:'+ip,20,900000))throw Error('try-later');if(typeof newPassword!=='string'||newPassword.length<14||newPassword.length>256)throw Error('new-password-invalid');
  this.db.exec('BEGIN IMMEDIATE');try{const row=this.link(token,'reset');const verified=this.db.prepare('SELECT email FROM verified_emails WHERE user_id=?').get(row.user_id);if(verified?.email!==row.email)throw Error('link-invalid');
   this.db.prepare('UPDATE users SET password=? WHERE id=?').run(makeHash(newPassword),row.user_id);
   this.db.prepare('DELETE FROM mfa_grants WHERE token IN (SELECT token FROM sessions WHERE user_id=?)').run(row.user_id);
   this.db.prepare('DELETE FROM sessions WHERE user_id=?').run(row.user_id);
   this.db.prepare('DELETE FROM recovery_codes WHERE user_id=?').run(row.user_id);
   this.db.prepare('DELETE FROM mfa_pending WHERE user_id=?').run(row.user_id);
   this.invalidate(row.user_id);
   this.db.prepare('INSERT INTO activity(user_id,action,at) VALUES(?,?,?)').run(row.user_id,'password-reset',new Date(this.clock()).toISOString());
   this.db.exec('COMMIT');return {changed:true,loginRequired:true};
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 async deliver(send,{limit=10}={}){if(!this.enabled)return [];if(typeof send!=='function'||!Number.isInteger(limit)||limit<1||limit>50)throw Error('invalid-mail-worker');const results=[];
  for(let i=0;i<limit;i++){const now=this.clock(),lease=randomUUID();let row;
   this.db.exec('BEGIN IMMEDIATE');try{
    this.db.prepare("UPDATE account_mail SET sealed=NULL,status='expired',lease=NULL WHERE status IN ('pending','sending','dead') AND link_digest IN (SELECT digest FROM account_links WHERE used=1 OR expires<=?)").run(now);
    this.db.prepare('DELETE FROM account_mail WHERE created<? AND sealed IS NULL').run(now-7*86400000);
    this.db.prepare('DELETE FROM account_links WHERE expires<?').run(now-7*86400000);
    row=this.db.prepare("SELECT * FROM account_mail WHERE (status='pending' AND next_at<=?) OR (status='sending' AND lease_until<=?) ORDER BY created,id LIMIT 1").get(now,now);
    if(row)this.db.prepare("UPDATE account_mail SET status='sending',lease=?,lease_until=?,attempts=attempts+1 WHERE id=?").run(lease,now+120000,row.id);
    this.db.exec('COMMIT');
   }catch(e){this.db.exec('ROLLBACK');throw e;}if(!row)break;
   try{await send({...this.decode(row.id,row.sealed),id:row.id});this.db.prepare("UPDATE account_mail SET status='sent',sealed=NULL,lease=NULL WHERE id=? AND lease=?").run(row.id,lease);results.push({id:row.id,status:'sent'});}catch{const status=row.attempts+1>=5?'dead':'pending';this.db.prepare('UPDATE account_mail SET status=?,next_at=?,lease=NULL WHERE id=? AND lease=?').run(status,now+Math.min(300000,1000*2**row.attempts),row.id,lease);results.push({id:row.id,status});}
  }return results;
 }
 health(){return {available:this.enabled,counts:this.db.prepare('SELECT status,COUNT(*) count FROM account_mail GROUP BY status').all()};}
}
