// Server-owned intent and atomic application. Not exposed through generic browser
// commands. A provider-specific signature adapter and checkout binding are still required.
import {randomUUID,createHash} from 'node:crypto';
import {PaymentInbox} from './payment-inbox.mjs';
import {execute} from '../dist/core/domain.mjs';
import {postJournal} from '../dist/core/ledger.mjs';
const requireValue=(ok,reason)=>{if(!ok)throw Error(reason);};
export class PaymentService {
 constructor(store,{provider,merchant,secret,verifyEvent,testMode=true,clock=()=>Date.now()}={}){
  requireValue(typeof testMode==='boolean'&&(testMode||typeof verifyEvent==='function'),'provider-verifier-required');
  this.store=store;this.db=store.db;this.provider=provider;this.merchant=merchant;this.testMode=testMode;this.clock=clock;
  this.db.exec('CREATE TABLE IF NOT EXISTS payment_request_keys(actor_id TEXT NOT NULL,request_key TEXT NOT NULL,order_id TEXT NOT NULL,reference TEXT NOT NULL,PRIMARY KEY(actor_id,request_key));');
  this.inbox=new PaymentInbox(null,{db:this.db,provider,merchant,secret,verifyEvent,clock,applyOutcome:event=>this.apply(event)});
 }
 persist(before,after){requireValue(after.revision===before.revision+1&&after.audit.length===before.audit.length+1,'invalid-payment-revision');const previous=this.db.prepare('SELECT digest FROM domain_events ORDER BY revision DESC LIMIT 1').get()?.digest||'',event=after.audit.at(-1),body=JSON.stringify(event),digest=createHash('sha256').update(previous+'\n'+body).digest('hex');this.db.prepare('UPDATE domain_state SET revision=?,body=? WHERE id=1').run(after.revision,JSON.stringify(after));this.db.prepare('INSERT INTO domain_events VALUES(?,?,?,?)').run(event.revision,body,digest,previous);}
 createIntent(actorId,input){requireValue(input&&Object.getPrototypeOf(input)===Object.prototype&&Object.keys(input).every(k=>['orderId','key','expectedRevision'].includes(k))&&typeof input.orderId==='string'&&typeof input.key==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(input.key)&&Number.isSafeInteger(input.expectedRevision),'invalid-payment-request');
  this.db.exec('BEGIN IMMEDIATE');try{
   const before=this.store.snapshot(),actor=before.users.find(u=>u.id===actorId),order=before.orders.find(o=>o.id===input.orderId);requireValue(actor&&!actor.disabled&&order&&order.customerId===actorId,'payment-owner-required');
   const old=this.db.prepare('SELECT * FROM payment_request_keys WHERE actor_id=? AND request_key=?').get(actorId,input.key);
   if(old){requireValue(old.order_id===input.orderId,'payment-request-conflict');const intent=this.db.prepare('SELECT * FROM payment_intents WHERE reference=?').get(old.reference);requireValue(intent&&intent.provider===this.provider&&intent.merchant===this.merchant&&before.payments.find(p=>p.reference===old.reference)?.test===this.testMode,'payment-configuration-changed');this.db.exec('COMMIT');return {reference:intent.reference,orderId:intent.order_id,amountBaisa:intent.amount,currency:intent.currency,replayed:true,test:this.testMode};}
   requireValue(before.revision===input.expectedRevision,'revision-conflict');requireValue(Number.isSafeInteger(order.priceBaisa)&&order.priceBaisa>0,'invalid-payment-amount');
   const reference='pay-'+randomUUID(),out=execute(before,actorId,{type:'payment.prepare',key:'server-payment:'+input.key,payload:{id:order.id,reference,provider:this.provider,merchant:this.merchant,test:this.testMode,source:'server'}},new Date(this.clock()).toISOString());
   const intent={reference,orderId:order.id,amountBaisa:order.priceBaisa,currency:'OMR'};
   this.inbox.registerIntent(intent);this.db.prepare('INSERT INTO payment_request_keys VALUES(?,?,?,?)').run(actorId,input.key,order.id,reference);this.persist(before,out.state);this.db.exec('COMMIT');return {...intent,replayed:false,test:this.testMode};
  }catch(e){if(this.db.isTransaction)this.db.exec('ROLLBACK');throw e;}
 }
 apply(event){requireValue(this.db.isTransaction,'payment-transaction-required');const before=this.store.snapshot(),s=structuredClone(before),o=s.orders.find(o=>o.id===event.orderId),payment=s.payments.find(p=>p.reference===event.reference&&p.provider===event.provider);
  requireValue(payment&&o&&payment.status==='pending_verification'&&o.status==='accepted'&&payment.amountBaisa===event.amountBaisa&&o.priceBaisa===event.amountBaisa&&payment.currency===event.currency&&payment.merchant===event.merchant&&payment.test===this.testMode,'payment-state-mismatch');
  requireValue(!s.payments.some(p=>p.id!==payment.id&&p.orderId===o.id&&p.status==='captured'),'already-paid');
  const now=new Date(this.clock()).toISOString();payment.status=event.status;payment.transactionId=event.transactionId;payment.initiatedAt=payment.at;payment.at=now;payment.verifiedAt=now;payment.verifiedBy='provider:'+this.provider;
  // Captured funds remain a clearing liability; this is not a bank payout or tax invoice.
  postJournal(s,now);s.notifications.push({id:'payment-result-'+event.reference,userId:o.customerId,kind:'payment-'+event.status,entityId:o.id,at:now,read:false});s.revision++;
  s.audit.push({id:'audit-payment-'+event.reference,revision:s.revision,actorId:'system:payment:'+this.provider,action:'payment.'+event.status,entityId:payment.id,at:now});this.persist(before,s);
 }
 receive(message){return this.inbox.receive(message);}
 close(){this.inbox.close();}
}
