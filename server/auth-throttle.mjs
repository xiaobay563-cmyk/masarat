import {createHash} from 'node:crypto';
// One atomic SQLite statement per attempt; counters survive restarts and are
// shared by independent connections. Store no raw address, email or secret.
export class AuthThrottle {
 constructor(db,{clock=()=>Date.now()}={}){this.db=db;this.clock=clock;this.nextCleanup=0;db.exec('PRAGMA busy_timeout=5000;CREATE TABLE IF NOT EXISTS auth_attempts(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires INTEGER NOT NULL);CREATE INDEX IF NOT EXISTS auth_attempts_expiry ON auth_attempts(expires);');}
 take(scope,subject,limit,windowMs){if(typeof scope!=='string'||typeof subject!=='string'||!Number.isSafeInteger(limit)||limit<1||!Number.isSafeInteger(windowMs)||windowMs<1)throw Error('invalid-auth-limit');const now=this.clock();if(now>=this.nextCleanup){this.db.prepare('DELETE FROM auth_attempts WHERE expires<=?').run(now);this.nextCleanup=now+60000;}const key=createHash('sha256').update(JSON.stringify([scope,subject])).digest('hex');const row=this.db.prepare(`INSERT INTO auth_attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN auth_attempts.expires<=? THEN 1 ELSE MIN(auth_attempts.count+1,?) END,expires=CASE WHEN auth_attempts.expires<=? THEN excluded.expires ELSE auth_attempts.expires END RETURNING count`).get(key,now+windowMs,now,limit+1,now);return row.count<=limit;}
}
