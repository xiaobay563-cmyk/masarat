/* Standalone identity service. The delivery adapter and HTTP binding are intentionally deferred. */
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,randomInt,scryptSync,createHmac,timingSafeEqual,createHash} from 'node:crypto';
export class IdentityError extends Error{}
const fail=m=>{throw new IdentityError(m);};
const digest=x=>createHash('sha256').update(x).digest('hex');
const phone=p=>{if(typeof p!=='string'||!/^\+968[279]\d{7}$/.test(p))fail('invalid-phone');return p;};
const secretPassword=p=>{if(typeof p!=='string'||p.length<12||p.length>128)fail('weak-password');return p;};
function passwordHash(p,salt=randomBytes(16).toString('hex')){return salt+':'+scryptSync(p,salt,64).toString('hex');}
function equal(a,b){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
export class IdentityService{
 constructor(filename,{secret,deliver,clock=()=>Date.now()}={}){
  if(typeof secret!=='string'||secret.length<32)fail('identity-secret-required');if(typeof deliver!=='function')fail('delivery-adapter-required');
  this.secret=secret;this.deliver=deliver;this.clock=clock;this.db=new DatabaseSync(filename);
  this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
   CREATE TABLE IF NOT EXISTS identity_users(id TEXT PRIMARY KEY,phone TEXT UNIQUE,name TEXT,role TEXT,password TEXT,disabled INTEGER DEFAULT 0,verified INTEGER);
   CREATE TABLE IF NOT EXISTS identity_challenges(id TEXT PRIMARY KEY,phone TEXT,purpose TEXT,digest TEXT,expires INTEGER,attempts INTEGER,consumed INTEGER DEFAULT 0);
   CREATE TABLE IF NOT EXISTS identity_rate(key TEXT PRIMARY KEY,count INTEGER,until INTEGER);
   CREATE TABLE IF NOT EXISTS identity_grants(token TEXT PRIMARY KEY,phone TEXT,purpose TEXT,expires INTEGER,consumed INTEGER DEFAULT 0);
   CREATE TABLE IF NOT EXISTS identity_sessions(token TEXT PRIMARY KEY,user_id TEXT REFERENCES identity_users(id),expires INTEGER);
  `);
 }
 limit(key,max,seconds){const now=this.clock();this.db.exec('BEGIN IMMEDIATE');try{const row=this.db.prepare('SELECT * FROM identity_rate WHERE key=?').get(key);if(row&&row.until>now&&row.count>=max)fail('rate-limited');this.db.prepare('INSERT OR REPLACE INTO identity_rate VALUES(?,?,?)').run(key,row&&row.until>now?row.count+1:1,row&&row.until>now?row.until:now+seconds*1000);this.db.exec('COMMIT');}catch(e){this.db.exec('ROLLBACK');throw e;}}

 async challenge(number,purpose){phone(number);if(!['register','reset','login'].includes(purpose))fail('invalid-purpose');this.limit('otp:'+number,3,600);
  const id=randomBytes(16).toString('hex'),code=String(randomInt(100000,1000000)),expires=this.clock()+300000;
  const hash=createHmac('sha256',this.secret).update(id+':'+code).digest('hex');
  this.db.prepare('UPDATE identity_challenges SET consumed=1 WHERE phone=? AND purpose=?').run(number,purpose);
  this.db.prepare('INSERT INTO identity_challenges VALUES(?,?,?,?,?,0,0)').run(id,number,purpose,hash,expires);
  // Same response regardless of account existence; no code is returned or logged here.
  try{await this.deliver({phone:number,code,purpose,expires});}catch{this.db.prepare('UPDATE identity_challenges SET consumed=1 WHERE id=?').run(id);fail('delivery-unavailable');}
  return {challengeId:id,expires};
 }
 verify(challengeId,code){const now=this.clock();this.db.exec('BEGIN IMMEDIATE');try{const r=this.db.prepare('SELECT * FROM identity_challenges WHERE id=?').get(challengeId);
  if(!r||r.consumed||r.expires<=now||r.attempts>=5){this.db.exec('COMMIT');fail('invalid-challenge');}
  this.db.prepare('UPDATE identity_challenges SET attempts=attempts+1 WHERE id=?').run(challengeId);
  if(!equal(createHmac('sha256',this.secret).update(challengeId+':'+String(code)).digest('hex'),r.digest)){this.db.exec('COMMIT');fail('invalid-code');}
  this.db.prepare('UPDATE identity_challenges SET consumed=1 WHERE id=?').run(challengeId);const token=randomBytes(32).toString('hex');
  this.db.prepare('INSERT INTO identity_grants VALUES(?,?,?,?,0)').run(digest(token),r.phone,r.purpose,now+300000);this.db.exec('COMMIT');return {grant:token,purpose:r.purpose};
 }catch(e){if(this.db.isTransaction)this.db.exec('ROLLBACK');throw e;}}
 consumeGrant(grant,purpose){const r=this.db.prepare('SELECT * FROM identity_grants WHERE token=?').get(digest(grant));if(!r||r.consumed||r.expires<=this.clock()||r.purpose!==purpose)fail('invalid-grant');this.db.prepare('UPDATE identity_grants SET consumed=1 WHERE token=?').run(digest(grant));return r;}
 register({grant,name,role,password}){secretPassword(password);if(typeof name!=='string'||!name.trim()||name.length>100)fail('invalid-name');if(!['student','teacher','parent','provider','driver','owner','landlord'].includes(role))fail('invalid-role');this.db.exec('BEGIN IMMEDIATE');try{const g=this.consumeGrant(grant,'register');if(this.db.prepare('SELECT id FROM identity_users WHERE phone=?').get(g.phone))fail('account-exists');const id=randomBytes(16).toString('hex');this.db.prepare('INSERT INTO identity_users VALUES(?,?,?,?,?,0,?)').run(id,g.phone,name.trim(),role,passwordHash(password),this.clock());this.db.exec('COMMIT');return {id,name:name.trim(),role};}catch(e){this.db.exec('ROLLBACK');throw e;}}
 login(number,password,{otpGrant}={}){phone(number);if(typeof password!=='string'||password.length>128)fail('invalid-credentials');this.limit('login:'+number,8,900);const u=this.db.prepare('SELECT * FROM identity_users WHERE phone=?').get(number);
  const stored=u?.password||'0123456789abcdef0123456789abcdef:'+('0'.repeat(128));
  if(!equal(passwordHash(password,stored.split(':')[0]),stored)||!u||u.disabled)fail('invalid-credentials');
  // All operational accounts require an additional verified code at login.
  if(['admin','provider','owner','driver','landlord'].includes(u.role)){this.db.exec('BEGIN IMMEDIATE');try{const g=this.consumeGrant(otpGrant||'','login');if(g.phone!==number)fail('invalid-grant');this.db.exec('COMMIT');}catch(e){this.db.exec('ROLLBACK');throw e;}}
  const token=randomBytes(32).toString('hex'),expires=this.clock()+8*3600000;this.db.prepare('INSERT INTO identity_sessions VALUES(?,?,?)').run(digest(token),u.id,expires);return {token,expires,user:{id:u.id,name:u.name,role:u.role}};
 }
 session(token){const r=this.db.prepare('SELECT u.id,u.name,u.role,u.phone FROM identity_sessions s JOIN identity_users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.disabled=0').get(digest(token),this.clock());if(!r)fail('session-expired');return r;}
 logout(token){this.db.prepare('DELETE FROM identity_sessions WHERE token=?').run(digest(token));}
 resetPassword(grant,password){secretPassword(password);this.db.exec('BEGIN IMMEDIATE');try{const g=this.consumeGrant(grant,'reset'),u=this.db.prepare('SELECT id FROM identity_users WHERE phone=? AND disabled=0').get(g.phone);if(u){this.db.prepare('UPDATE identity_users SET password=? WHERE id=?').run(passwordHash(password),u.id);this.db.prepare('DELETE FROM identity_sessions WHERE user_id=?').run(u.id);}this.db.exec('COMMIT');return {ok:true};}catch(e){this.db.exec('ROLLBACK');throw e;}}
 close(){this.db.close();}
}
