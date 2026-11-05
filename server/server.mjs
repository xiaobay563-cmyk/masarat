import {setImmediate as yieldToIO} from 'node:timers/promises';
import {AuthThrottle} from './auth-throttle.mjs';
import {AccountRecovery} from './account-recovery.mjs';
import {smtpMailer} from './smtp.mjs';
import {MfaRotation} from './mfa-rotation.mjs';
import {AccountSecurity} from './account-security.mjs';
import {DocumentVault} from './document-vault.mjs';
import {ServerDocuments} from './server-documents.mjs';
import {clamavScanner} from './clamav.mjs';
import {canReadDocument} from '../dist/core/document-access.mjs';
import {DomainStore} from './domain-store.mjs';
import {BusinessAPI} from './business-api.mjs';
import {verifyTotp} from './totp.mjs';
import {validateDeployment} from '../deploy/preflight.mjs';
import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,scryptSync,timingSafeEqual,createHash,createHmac} from 'node:crypto';
import {readFileSync,existsSync,mkdirSync} from 'node:fs';
import {resolve,extname,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),port=Number(process.env.PORT||8080),origin=process.env.APP_ORIGIN||`http://localhost:${port}`;
if(process.env.DEPLOYMENT_MODE==='staging'){const errors=validateDeployment(process.env);if(errors.length)throw Error(errors.join('; '));}
const database=process.env.DB_PATH||resolve(root,'server/runtime/masarat.sqlite');mkdirSync(dirname(database),{recursive:true});
const db=new DatabaseSync(database);db.exec(`PRAGMA journal_mode=WAL;PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL,role TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY,user_id TEXT,action TEXT NOT NULL,at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS consents(user_id TEXT PRIMARY KEY REFERENCES users(id),adult INTEGER,analytics INTEGER,marketing INTEGER,whatsapp INTEGER,updated TEXT);
CREATE TABLE IF NOT EXISTS ads(id TEXT PRIMARY KEY,title TEXT,path TEXT,status TEXT);
CREATE TABLE IF NOT EXISTS webhook_events(id TEXT PRIMARY KEY,at TEXT);
CREATE TABLE IF NOT EXISTS mfa_grants(token TEXT PRIMARY KEY,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mfa_replays(user_id TEXT NOT NULL,counter INTEGER NOT NULL,PRIMARY KEY(user_id,counter));
`);
const accountSecurity=new AccountSecurity(db);
const mfaRotation=new MfaRotation(db,{key:process.env.VAULT_KEY?Buffer.from(process.env.VAULT_KEY,'base64'):undefined,bootstrap:process.env.ADMIN_TOTP_SECRET});
const recoveryEnabled=process.env.ENABLE_ACCOUNT_EMAIL==='true';
const accountRecovery=new AccountRecovery(db,{enabled:recoveryEnabled,key:process.env.VAULT_KEY?Buffer.from(process.env.VAULT_KEY,'base64'):undefined,origin});
let mailBusy=false;
if(recoveryEnabled){
 const deliverMail=smtpMailer({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||465),user:process.env.SMTP_USER,password:process.env.SMTP_PASSWORD,from:process.env.SMTP_FROM});
 setInterval(async()=>{if(mailBusy)return;mailBusy=true;try{await accountRecovery.deliver(deliverMail);}catch{console.error('account-mail-worker-failed');}finally{mailBusy=false;}},5000).unref();
}
const businessStore=new DomainStore(database),businessAPI=new BusinessAPI(businessStore);
if(businessStore.snapshot().mode==='demo')throw Error('Refusing to serve a local demo database as shared business data');
let vault=null,documents=null;
if(process.env.VAULT_KEY){const key=Buffer.from(process.env.VAULT_KEY,'base64');if(key.length!==32||key.toString('base64')!==process.env.VAULT_KEY)throw Error('invalid-vault-key');vault=new DocumentVault(resolve(dirname(database),'documents'),{key,scan:clamavScanner({host:process.env.CLAMAV_HOST||'clamav',port:Number(process.env.CLAMAV_PORT||3310)}),canRead:(actor,row)=>{const state=businessStore.snapshot(),d=state.documents?.find(d=>d.blobKey===row.id);return !!d&&canReadDocument(state,actor.id,d.id);}});documents=new ServerDocuments({store:businessStore,vault});}
const sessionHash=req=>hash((req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('masarat_session='))?.slice(16)||'');
const now=()=>new Date().toISOString(),hash=s=>createHash('sha256').update(s).digest('hex');
function password(s,salt=randomBytes(16).toString('hex')){return salt+':'+scryptSync(s,salt,64).toString('hex')}
function verify(s,stored){const [salt]=stored.split(':');return timingSafeEqual(Buffer.from(password(s,salt)),Buffer.from(stored))}
function event(id,action){db.prepare('INSERT INTO activity(user_id,action,at) VALUES(?,?,?)').run(id,action,now())}
if(process.env.ADMIN_EMAIL&&process.env.ADMIN_PASSWORD){if(process.env.ADMIN_PASSWORD.length<14)throw Error('ADMIN_PASSWORD must be at least 14 characters');db.prepare('INSERT OR IGNORE INTO users VALUES(?,?,?,?,?,?)').run(randomBytes(12).toString('hex'), 'مدير المنصة',process.env.ADMIN_EMAIL.toLowerCase(),password(process.env.ADMIN_PASSWORD),'admin',now())}
const authThrottle=new AuthThrottle(db);
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
async function raw(req,maxBytes=65536){let parts=[],size=0;for await(const c of req){size+=c.length;if(size>maxBytes)throw Error('body-too-large');parts.push(c)}return Buffer.concat(parts)}
function disabledAccount(id){if(!businessStore.actor(id)?.disabled)return false;db.exec('BEGIN IMMEDIATE');try{db.prepare('DELETE FROM mfa_grants WHERE token IN (SELECT token FROM sessions WHERE user_id=?)').run(id);const revoked=db.prepare('DELETE FROM sessions WHERE user_id=?').run(id).changes;if(revoked)event(id,'disabled-sessions-revoked');db.exec('COMMIT');return true;}catch(e){db.exec('ROLLBACK');throw e;}}
function user(req){const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('masarat_session='))?.slice(16);if(!token)return null;const identity=db.prepare('SELECT users.id,name,email,role,created FROM sessions JOIN users ON users.id=sessions.user_id WHERE token=? AND expires>?').get(hash(token),Date.now());return identity&&!disabledAccount(identity.id)?identity:null;}
const server=http.createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');try{const url=new URL(req.url,origin),p=url.pathname;
if(p==='/healthz'&&req.method==='GET'){db.prepare('SELECT 1').get();return send(res,200,{status:'ok',mode:process.env.DEPLOYMENT_MODE||'development',businessSync:'api-only'});}
if(p==='/api/whatsapp/webhook'){
 if(req.method==='GET'){if(process.env.WHATSAPP_VERIFY_TOKEN&&url.searchParams.get('hub.verify_token')===process.env.WHATSAPP_VERIFY_TOKEN&&url.searchParams.get('hub.mode')==='subscribe'){res.end(url.searchParams.get('hub.challenge')||'');return}return send(res,403,{error:'verification-failed'})}
 if(req.method!=='POST')return send(res,405,{error:'method'});
 if(!process.env.META_APP_SECRET)return send(res,503,{error:'not-configured'});
 const b=await raw(req),expected='sha256='+createHmac('sha256',process.env.META_APP_SECRET).update(b).digest('hex'),signature=req.headers['x-hub-signature-256']||'';
 if(signature.length!==expected.length||!timingSafeEqual(Buffer.from(signature),Buffer.from(expected)))return send(res,403,{error:'signature'});
 // Store only a deduplication hash. Message handling and outbound sends are deliberately not implemented.
 db.prepare('INSERT OR IGNORE INTO webhook_events VALUES(?,?)').run(hash(b),now());return send(res,200,{received:true,processing:false});
}
if(p.startsWith('/api/')){
 // Let queued sockets finish parsing headers before CPU-heavy synchronous SQLite/domain work.
 await yieldToIO();
 const mutating=!['GET','HEAD'].includes(req.method);if(mutating&&req.headers.origin!==origin)return send(res,403,{error:'origin'});
 if(['/api/login','/api/register'].includes(p)&&req.method==='POST'){
 if(!authThrottle.take('login',req.socket.remoteAddress||'unknown',15,600000))return send(res,429,{error:'try-later'});
 const b=JSON.parse((await raw(req)).toString());if(typeof b.email!=='string'||!/^\S+@\S+\.\S+$/.test(b.email)||typeof b.password!=='string'||b.password.length>256)return send(res,400,{error:'invalid-input'});b.email=b.email.toLowerCase().trim();
 if(p==='/api/register'){if(process.env.ENABLE_REGISTRATION!=='true')return send(res,503,{error:'registration-disabled'});if(b.password.length<12||typeof b.name!=='string'||b.name.length<2||b.name.length>80||!['student','teacher','parent','driver','owner','landlord','provider'].includes(b.role))return send(res,400,{error:'invalid-input'});try{db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run(randomBytes(12).toString('hex'),b.name,b.email,password(b.password),b.role,now())}catch{return send(res,409,{error:'account-unavailable'})}}
 const u=db.prepare('SELECT * FROM users WHERE email=?').get(b.email);if(!u||disabledAccount(u.id)||!verify(b.password,u.password))return send(res,401,{error:'invalid-credentials'});const token=randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(token),u.id,Date.now()+8*3600000);res.setHeader('Set-Cookie',`masarat_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800${origin.startsWith('https:')?'; Secure':''}`);event(u.id,'login');return send(res,200,{user:{id:u.id,name:u.name,role:u.role}});
 }
 if(['/api/password/request','/api/password/reset'].includes(p)&&req.method==='POST'){
  const b=JSON.parse((await raw(req)).toString());try{const result=p.endsWith('/request')?accountRecovery.requestReset(b.email,req.socket.remoteAddress):accountRecovery.reset(b.token,b.newPassword,password,req.socket.remoteAddress);return send(res,p.endsWith('/request')?202:200,result);}catch(e){return send(res,e.message==='recovery-not-configured'?503:e.message==='try-later'?429:400,{error:['recovery-not-configured','try-later','invalid-email','new-password-invalid','link-invalid'].includes(e.message)?e.message:'recovery-failed'});}
 }
 const u=user(req);if(!u)return send(res,401,{error:'login-required'});
 if(p==='/api/mfa/recovery'&&req.method==='POST'){
  if(u.role!=='admin')return send(res,403,{error:'admin-required'});
  const body=JSON.parse((await raw(req)).toString());try{const result=accountSecurity.redeem(u.id,body.code,sessionHash(req));event(u.id,'mfa-recovered');return send(res,200,result);}catch(e){event(u.id,'mfa-recovery-failed');return send(res,e.message==='recovery-rate-limited'?429:403,{error:e.message==='recovery-rate-limited'?e.message:'recovery-invalid'});}
 }
 if(p==='/api/email/verify'&&req.method==='POST'){
  const b=JSON.parse((await raw(req)).toString());try{return send(res,200,accountRecovery.verifyEmail(u.id,b.token));}catch{return send(res,400,{error:'link-invalid'});}
 }
 if(p.startsWith('/api/account/')){
  const token=sessionHash(req),assured=!!db.prepare('SELECT token FROM mfa_grants WHERE token=? AND expires>?').get(token,Date.now());
  if(u.role==='admin'&&!assured)return send(res,403,{error:'mfa-required'});
  if(p==='/api/account/security'&&req.method==='GET')return send(res,200,{role:u.role,sessions:db.prepare('SELECT token,expires FROM sessions WHERE user_id=? AND expires>?').all(u.id,Date.now()).map(s=>({current:s.token===token,expires:s.expires})),recoveryCodesRemaining:u.role==='admin'?accountSecurity.remaining(u.id):null,mfaRotation:u.role==='admin'?mfaRotation.status(u.id):null,emailRecovery:accountRecovery.status(u.id)});
  if(req.method!=='POST')return send(res,404,{error:'not-found'});
  const b=JSON.parse((await raw(req)).toString()),stored=db.prepare('SELECT password FROM users WHERE id=?').get(u.id).password;
  if(!authThrottle.take('security',u.id,5,300000))return send(res,429,{error:'try-later'});
  if(typeof b.password!=='string'||b.password.length>256||!verify(b.password,stored))return send(res,403,{error:'password-invalid'});
  if(p==='/api/account/email-verification'){try{const result=accountRecovery.requestVerification(u.id);event(u.id,'email-verification-requested');return send(res,202,result);}catch(e){return send(res,e.message==='recovery-not-configured'?503:e.message==='try-later'?429:400,{error:e.message});}}
  if(['/api/account/mfa-begin','/api/account/mfa-confirm','/api/account/mfa-cancel'].includes(p)){
   if(u.role!=='admin')return send(res,403,{error:'admin-required'});
   try{const result=p.endsWith('mfa-begin')?mfaRotation.begin(u.id):p.endsWith('mfa-cancel')?mfaRotation.cancel(u.id):mfaRotation.confirm(u.id,{id:b.id,code:b.code,session:token});event(u.id,p.endsWith('mfa-confirm')?'mfa-key-rotated':p.endsWith('mfa-begin')?'mfa-rotation-started':'mfa-rotation-cancelled');return send(res,200,result);}catch(e){return send(res,e.message==='mfa-rotation-not-configured'?503:400,{error:e.message});}
  }
  if(p==='/api/account/recovery-codes'){if(u.role!=='admin')return send(res,403,{error:'admin-required'});const codes=accountSecurity.rotate(u.id);event(u.id,'recovery-codes-rotated');return send(res,200,{codes});}
  if(p==='/api/account/revoke-others'){const revoked=accountSecurity.revokeOthers(u.id,token);event(u.id,'other-sessions-revoked');return send(res,200,{revoked});}
  if(p==='/api/account/password'){
   if(typeof b.newPassword!=='string'||b.newPassword.length<14||b.newPassword.length>256||b.newPassword===b.password)return send(res,400,{error:'new-password-invalid'});
   const next=password(b.newPassword);db.exec('BEGIN IMMEDIATE');try{db.prepare('UPDATE users SET password=? WHERE id=?').run(next,u.id);db.prepare('DELETE FROM mfa_grants WHERE token IN (SELECT token FROM sessions WHERE user_id=?)').run(u.id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);accountRecovery.invalidate(u.id);event(u.id,'password-changed');db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}res.setHeader('Set-Cookie','masarat_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');return send(res,200,{loginRequired:true});
  }
  return send(res,404,{error:'not-found'});
 }
 if(p==='/api/mfa/verify'&&req.method==='POST'){
  if(u.role!=='admin')return send(res,403,{error:'admin-required'});let activeSecret;try{activeSecret=mfaRotation.active(u.id);}catch{return send(res,503,{error:'mfa-seed-unavailable'});}if(!activeSecret)return send(res,503,{error:'mfa-not-configured'});
  if(!authThrottle.take('mfa',u.id,5,300000))return send(res,429,{error:'try-later'});
  const body=JSON.parse((await raw(req)).toString()),counter=verifyTotp(activeSecret,body.code);if(counter===null)return send(res,403,{error:'mfa-invalid'});
  const saved=db.prepare('INSERT OR IGNORE INTO mfa_replays VALUES(?,?)').run(u.id,counter);if(saved.changes!==1)return send(res,403,{error:'mfa-replayed'});db.prepare('INSERT OR REPLACE INTO mfa_grants VALUES(?,?)').run(sessionHash(req),Date.now()+600000);event(u.id,'mfa-verified');return send(res,200,{verified:true,expiresInSeconds:600});
 }
 if(p==='/api/business/documents'||p.startsWith('/api/business/documents/')){
  if(!documents)return send(res,503,{error:'document-storage-not-configured'});
  const assured=!!db.prepare('SELECT token FROM mfa_grants WHERE token=? AND expires>?').get(sessionHash(req),Date.now());
  try{const actor=businessAPI.context(u,assured),parts=p.split('/'),id=parts[4];
   if(!id&&req.method==='GET')return send(res,200,{documents:documents.list(actor)});
   if(!id&&req.method==='POST'){const name=decodeURIComponent(req.headers['x-file-name']||'');const bytes=await raw(req,5242880);const result=await documents.upload(actor,{name,bytes,purpose:url.searchParams.get('purpose'),orderId:url.searchParams.get('orderId')||undefined});event(u.id,'document-upload:'+result.id);return send(res,201,result);}
   if(id&&parts.length===5&&req.method==='GET'){const file=documents.read(actor,id);res.writeHead(200,{'Content-Type':file.mime,'Content-Length':file.bytes.length,'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name),'Cache-Control':'no-store','Content-Security-Policy':"sandbox; default-src 'none'"});res.end(file.bytes);event(u.id,'document-read:'+id);return;}
   if(id&&req.method==='POST'&&parts[5]==='rescan'&&parts.length===6){const result=await documents.rescan(actor,id);event(u.id,'document-rescan:'+id);return send(res,200,result);}
   if(id&&req.method==='POST'&&parts[5]==='delete'&&parts.length===6){const result=documents.remove(actor,id);event(u.id,'document-delete:'+id);return send(res,200,result);}
   return send(res,404,{error:'not-found'});
  }catch(e){const code=e.message;return send(res,code==='mfa-required'?403:code==='body-too-large'||code==='document-size'?413:code==='document-access-denied'?404:code==='scanner-busy'?429:400,{error:/^[a-z]+(?:-[a-z]+)*$/.test(code)?code:'document-request-failed'});}
 }
 if(p==='/api/business'||p.startsWith('/api/business/')){
  const assured=!!db.prepare('SELECT token FROM mfa_grants WHERE token=? AND expires>?').get(sessionHash(req),Date.now());
  try{if(p==='/api/business'&&req.method==='GET')return send(res,200,businessAPI.read(u,assured));if(p==='/api/business/tracking'&&req.method==='POST')return send(res,200,businessAPI.track(u,assured,JSON.parse((await raw(req)).toString())));if(p==='/api/business/preview'&&req.method==='POST')return send(res,200,businessAPI.preview(u,assured,JSON.parse((await raw(req)).toString())));if(p==='/api/business/commands'&&req.method==='POST')return send(res,200,businessAPI.command(u,assured,JSON.parse((await raw(req)).toString())));return send(res,404,{error:'not-found'});}catch(e){return send(res,e.message==='mfa-required'?403:e.message==='revision-conflict'?409:e.message==='rate-limited'?429:400,{error:e.message});}
 }
 if(p==='/api/me'&&req.method==='GET')return send(res,200,{user:u,consent:db.prepare('SELECT * FROM consents WHERE user_id=?').get(u.id)||null});
 if(p==='/api/logout'&&req.method==='POST'){db.prepare('DELETE FROM mfa_grants WHERE token IN (SELECT token FROM sessions WHERE user_id=?)').run(u.id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);res.setHeader('Set-Cookie','masarat_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');return send(res,200,{ok:true})}
 if(p==='/api/consent'&&req.method==='POST'){const b=JSON.parse((await raw(req)).toString()),adult=b.adult===true,marketing=adult&&b.marketing===true;db.prepare('INSERT OR REPLACE INTO consents VALUES(?,?,?,?,?,?)').run(u.id,+adult,+(b.analytics===true),+marketing,+(marketing&&b.whatsapp===true),now());event(u.id,'consent-updated');return send(res,200,{ok:true})}
 if(p==='/api/export'&&req.method==='GET'){event(u.id,'data-export');return send(res,200,{user:u,consent:db.prepare('SELECT * FROM consents WHERE user_id=?').get(u.id),activity:db.prepare('SELECT action,at FROM activity WHERE user_id=?').all(u.id)})}
 if(p.startsWith('/api/admin/')){if(u.role!=='admin')return send(res,403,{error:'admin-required'});if(!db.prepare('SELECT token FROM mfa_grants WHERE token=? AND expires>?').get(sessionHash(req),Date.now()))return send(res,403,{error:'mfa-required'});
 if(p==='/api/admin/mail-health'&&req.method==='GET')return send(res,200,accountRecovery.health());
 if(p==='/api/admin/stats'&&req.method==='GET')return send(res,200,{users:db.prepare('SELECT COUNT(*) n FROM users').get().n,activity:db.prepare('SELECT COUNT(*) n FROM activity').get().n,ads:db.prepare('SELECT COUNT(*) n FROM ads').get().n,marketing:db.prepare('SELECT COUNT(*) n FROM consents WHERE marketing=1').get().n});
 if(p==='/api/admin/users'&&req.method==='GET'){event(u.id,'admin-users-view');return send(res,200,{users:db.prepare('SELECT id,name,role,created FROM users ORDER BY created DESC LIMIT 200').all()})}
 if(p.startsWith('/api/admin/users/')&&req.method==='GET'){const id=decodeURIComponent(p.split('/').at(-1)),target=db.prepare('SELECT id,name,email,role,created FROM users WHERE id=?').get(id);if(!target)return send(res,404,{error:'not-found'});event(u.id,'admin-profile-view:'+id);return send(res,200,{user:target,activity:db.prepare('SELECT action,at FROM activity WHERE user_id=? ORDER BY id DESC LIMIT 200').all(id),consent:db.prepare('SELECT * FROM consents WHERE user_id=?').get(id)})}
 if(p==='/api/admin/ads'&&req.method==='GET')return send(res,200,{ads:db.prepare('SELECT * FROM ads').all()});
 if(p==='/api/admin/ads'&&req.method==='POST'){const b=JSON.parse((await raw(req)).toString());if(typeof b.title!=='string'||b.title.length>80||!b.title.trim()||!['درب','عون','سكني'].includes(b.path)||!['draft','active','paused'].includes(b.status))return send(res,400,{error:'invalid-input'});const id=randomBytes(12).toString('hex');db.prepare('INSERT INTO ads VALUES(?,?,?,?)').run(id,b.title,b.path,b.status);event(u.id,'ad-created:'+id);return send(res,201,{id})}
 }
 return send(res,404,{error:'not-found'});
}
if(!['GET','HEAD'].includes(req.method))return send(res,405,{error:'method'});
const file=resolve(root,'dist','.'+(p==='/'?'/index.html':decodeURIComponent(p)));if(!file.startsWith(resolve(root,'dist')+'/')||!existsSync(file))return send(res,404,{error:'not-found'});const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.csv':'text/csv','.jpg':'image/jpeg','.ttf':'font/ttf','.png':'image/png'};res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');res.end(req.method==='HEAD'?undefined:readFileSync(file));
}catch(e){send(res,e.message==='body-too-large'?413:400,{error:'request-failed'})}});
server.requestTimeout=30000;server.headersTimeout=10000;server.keepAliveTimeout=65000;
server.listen(port,process.env.HOST||'127.0.0.1',8192,()=>console.log('Masarat listening on '+origin));
let closing=false;function shutdown(){if(closing)return;closing=true;const timer=setTimeout(()=>process.exit(1),10000);timer.unref();server.close(()=>{vault?.close();businessStore.close();db.close();clearTimeout(timer);process.exit(0);});}process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
