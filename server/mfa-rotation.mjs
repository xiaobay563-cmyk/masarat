import {randomBytes,randomUUID,createCipheriv,createDecipheriv} from 'node:crypto';
import {verifyTotp} from './totp.mjs';
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function secret(){let bits=0,value=0,out='';for(const byte of randomBytes(20)){value=(value<<8)|byte;bits+=8;while(bits>=5){bits-=5;out+=alphabet[(value>>>bits)&31];}}return out;}
// Account-specific seeds are encrypted at rest; bootstrap is only used before
// the first successful rotation. No seed is returned by status or audit APIs.
export class MfaRotation {
 constructor(db,{key,bootstrap,clock=()=>Date.now()}={}){
  if(key!==undefined&&(!Buffer.isBuffer(key)||key.length!==32))throw Error('mfa-key-invalid');
  this.db=db;this.key=key;this.bootstrap=bootstrap;this.clock=clock;
  db.exec(`CREATE TABLE IF NOT EXISTS mfa_seeds(user_id TEXT PRIMARY KEY,sealed TEXT NOT NULL,changed INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS mfa_pending(user_id TEXT PRIMARY KEY,id TEXT NOT NULL,sealed TEXT NOT NULL,expires INTEGER NOT NULL,attempts INTEGER NOT NULL);`);
  if(!db.prepare('PRAGMA table_info(mfa_seeds)').all().some(c=>c.name==='rotation_id'))db.exec('ALTER TABLE mfa_seeds ADD COLUMN rotation_id TEXT');
 }
 seal(user,value){if(!this.key)throw Error('mfa-rotation-not-configured');const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',this.key,iv);cipher.setAAD(Buffer.from('masarat-mfa-v1:'+user));const encrypted=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64');}
 open(user,value){if(!this.key)throw Error('mfa-rotation-not-configured');try{const bytes=Buffer.from(value,'base64'),cipher=createDecipheriv('aes-256-gcm',this.key,bytes.subarray(0,12));cipher.setAAD(Buffer.from('masarat-mfa-v1:'+user));cipher.setAuthTag(bytes.subarray(12,28));return Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString('utf8');}catch{throw Error('mfa-seed-unavailable');}}
 active(user){const row=this.db.prepare('SELECT sealed FROM mfa_seeds WHERE user_id=?').get(user);return row?this.open(user,row.sealed):this.bootstrap;}
 status(user){const row=this.db.prepare('SELECT changed FROM mfa_seeds WHERE user_id=?').get(user),pending=this.db.prepare('SELECT expires FROM mfa_pending WHERE user_id=?').get(user);return {available:!!this.key,changedAt:row?.changed??null,pendingUntil:pending&&pending.expires>this.clock()?pending.expires:null};}
 begin(user){const seed=secret(),id=randomUUID(),expires=this.clock()+600000;this.db.prepare('INSERT OR REPLACE INTO mfa_pending VALUES(?,?,?,?,0)').run(user,id,this.seal(user,seed),expires);return {id,secret:seed,expires,issuer:'Masarat',digits:6,period:30,algorithm:'SHA1'};}
 cancel(user){this.db.prepare('DELETE FROM mfa_pending WHERE user_id=?').run(user);return {cancelled:true};}
 confirm(user,{id,code,session}){
  this.db.exec('BEGIN IMMEDIATE');try{
   const now=this.clock();
   if(!this.db.prepare('SELECT token FROM sessions WHERE token=? AND user_id=? AND expires>?').get(session,user,now))throw Error('login-required');
   const completed=this.db.prepare('SELECT rotation_id FROM mfa_seeds WHERE user_id=?').get(user);
   if(typeof id==='string'&&completed?.rotation_id===id){this.db.exec('COMMIT');return {rotated:true,replayed:true,revoked:0,recoveryCodesInvalidated:true};}
   const row=this.db.prepare('SELECT * FROM mfa_pending WHERE user_id=?').get(user);
   if(!row||row.id!==id||row.expires<=now)throw Error('mfa-rotation-expired');
   if(row.attempts>=5)throw Error('mfa-rotation-limited');
   const counter=verifyTotp(this.open(user,row.sealed),code,now);
   if(counter===null){this.db.prepare('UPDATE mfa_pending SET attempts=attempts+1 WHERE user_id=?').run(user);this.db.exec('COMMIT');throw Error('mfa-invalid');}
   if(!this.db.prepare('SELECT token FROM sessions WHERE token=? AND user_id=? AND expires>?').get(session,user,now))throw Error('login-required');
   this.db.prepare('INSERT OR REPLACE INTO mfa_seeds(user_id,sealed,changed,rotation_id) VALUES(?,?,?,?)').run(user,row.sealed,now,id);
   this.db.prepare('DELETE FROM mfa_pending WHERE user_id=?').run(user);
   this.db.prepare('DELETE FROM recovery_codes WHERE user_id=?').run(user);
   this.db.prepare('DELETE FROM mfa_replays WHERE user_id=?').run(user);
   this.db.prepare('INSERT INTO mfa_replays VALUES(?,?)').run(user,counter);
   this.db.prepare('DELETE FROM mfa_grants WHERE token IN (SELECT token FROM sessions WHERE user_id=?)').run(user);
   const revoked=this.db.prepare('DELETE FROM sessions WHERE user_id=? AND token!=?').run(user,session).changes;
   this.db.prepare('INSERT INTO mfa_grants VALUES(?,?)').run(session,now+600000);
   this.db.exec('COMMIT');return {rotated:true,revoked,recoveryCodesInvalidated:true};
  }catch(e){if(this.db.isTransaction)this.db.exec('ROLLBACK');throw e;}
 }
}
