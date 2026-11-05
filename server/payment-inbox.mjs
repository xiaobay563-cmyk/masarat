// Verified event inbox; optional settlement hook shares this exact SQLite transaction.
// registerIntent must be called by trusted checkout code, never directly with a browser's amount.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {verifyWebhook} from './integration-boundary.mjs';
const token=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,100}$/.test(v);
function requireValue(ok,reason){if(!ok)throw Error(reason);}
export class PaymentInbox {
 constructor(filename,{provider,merchant,secret,clock=()=>Date.now(),db,applyOutcome,verifyEvent}){
  requireValue(token(provider)&&token(merchant)&&(typeof verifyEvent==='function'||typeof secret==='string'&&secret.length>=32),'invalid-payment-configuration');
  this.provider=provider;this.merchant=merchant;this.secret=secret;this.clock=clock;
  this.ownsDb=!db;this.db=db||new DatabaseSync(filename);this.applyOutcome=applyOutcome;this.verifyEvent=verifyEvent;
  this.db.exec(`PRAGMA busy_timeout=5000;
   CREATE TABLE IF NOT EXISTS payment_intents(reference TEXT PRIMARY KEY, order_id TEXT NOT NULL, amount INTEGER NOT NULL, currency TEXT NOT NULL, provider TEXT NOT NULL, merchant TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS payment_receipts(provider TEXT NOT NULL,event_id TEXT NOT NULL,digest TEXT NOT NULL,reference TEXT NOT NULL,transaction_id TEXT NOT NULL,payload TEXT NOT NULL,received INTEGER NOT NULL,PRIMARY KEY(provider,event_id));
   CREATE TABLE IF NOT EXISTS payment_applications(provider TEXT NOT NULL,reference TEXT NOT NULL,PRIMARY KEY(provider,reference));
   CREATE TABLE IF NOT EXISTS payment_outcomes(reference TEXT PRIMARY KEY,provider TEXT NOT NULL,transaction_id TEXT NOT NULL,status TEXT NOT NULL,UNIQUE(provider,transaction_id));`);
 }
 registerIntent({reference,orderId,amountBaisa,currency}){
  requireValue(token(reference)&&token(orderId)&&Number.isSafeInteger(amountBaisa)&&amountBaisa>0&&currency==='OMR','invalid-payment-intent');
  const old=this.db.prepare('SELECT * FROM payment_intents WHERE reference=?').get(reference);
  if(old){requireValue(old.order_id===orderId&&old.amount===amountBaisa&&old.currency===currency&&old.provider===this.provider&&old.merchant===this.merchant,'intent-conflict');return {reference,replayed:true};}
  this.db.prepare('INSERT INTO payment_intents VALUES(?,?,?,?,?,?)').run(reference,orderId,amountBaisa,currency,this.provider,this.merchant);
  return {reference,replayed:false};
 }
 receive({body,signature,timestamp}){
  requireValue(Buffer.isBuffer(body)&&body.length<=1048576,'invalid-payment-event');
  let event;if(this.verifyEvent){event=this.verifyEvent({body,signature,timestamp});requireValue(event&&typeof event.then!=='function','invalid-payment-event');}else{requireValue(verifyWebhook({body,signature,timestamp,secret:this.secret,now:this.clock()}),'invalid-payment-signature');try{event=JSON.parse(body.toString('utf8'));}catch{throw Error('invalid-payment-event');}}
  requireValue(event&&event.version===1&&event.provider===this.provider&&event.merchant===this.merchant&&['captured','failed'].includes(event.status)&&['eventId','reference','orderId','transactionId'].every(k=>token(event[k]))&&Number.isSafeInteger(event.amountBaisa)&&event.amountBaisa>0&&event.currency==='OMR','invalid-payment-event');
  const digest=createHash('sha256').update(body).digest('hex');
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const intent=this.db.prepare('SELECT * FROM payment_intents WHERE reference=?').get(event.reference);
   requireValue(intent&&intent.provider===this.provider&&intent.merchant===this.merchant&&intent.order_id===event.orderId&&intent.amount===event.amountBaisa&&intent.currency===event.currency,'payment-intent-mismatch');
   const old=this.db.prepare('SELECT digest,payload FROM payment_receipts WHERE provider=? AND event_id=?').get(this.provider,event.eventId);
   if(old){requireValue(old.digest===digest,'payment-event-conflict');const settled=this.applyOnce(JSON.parse(old.payload));this.db.exec('COMMIT');return {eventId:event.eventId,replayed:true,appliedToBusiness:settled,settled:settled&&event.status==='captured'};}
   const outcome=this.db.prepare('SELECT * FROM payment_outcomes WHERE reference=?').get(event.reference);
   if(outcome)requireValue(outcome.provider===this.provider&&outcome.transaction_id===event.transactionId&&outcome.status===event.status,'payment-outcome-conflict');
   const transaction=this.db.prepare('SELECT reference FROM payment_outcomes WHERE provider=? AND transaction_id=?').get(this.provider,event.transactionId);
   requireValue(!transaction||transaction.reference===event.reference,'payment-transaction-reused');
   if(!outcome)this.db.prepare('INSERT INTO payment_outcomes VALUES(?,?,?,?)').run(event.reference,this.provider,event.transactionId,event.status);
   // Persist only allowlisted normalized fields; do not retain raw card/customer data.
   const payload={version:1,provider:this.provider,merchant:this.merchant,eventId:event.eventId,reference:event.reference,orderId:event.orderId,transactionId:event.transactionId,amountBaisa:event.amountBaisa,currency:event.currency,status:event.status};
   this.db.prepare('INSERT INTO payment_receipts VALUES(?,?,?,?,?,?,?)').run(this.provider,event.eventId,digest,event.reference,event.transactionId,JSON.stringify(payload),this.clock());
   const settled=this.applyOnce(payload);
   this.db.exec('COMMIT');return {eventId:event.eventId,replayed:false,duplicateOutcome:Boolean(outcome),appliedToBusiness:settled,settled:settled&&event.status==='captured'};
  }catch(error){this.db.exec('ROLLBACK');throw error;}
 }
 applyOnce(payload){const old=this.db.prepare('SELECT 1 FROM payment_applications WHERE provider=? AND reference=?').get(this.provider,payload.reference);if(old)return true;if(!this.applyOutcome)return false;const result=this.applyOutcome(payload);requireValue(!result||typeof result.then!=='function','async-settlement-not-supported');this.db.prepare('INSERT INTO payment_applications VALUES(?,?)').run(this.provider,payload.reference);return true;}
 receipts(){return this.db.prepare('SELECT payload FROM payment_receipts WHERE provider=? ORDER BY received,event_id').all(this.provider).map(r=>JSON.parse(r.payload));}
 close(){if(this.ownsDb)this.db.close();}
}
