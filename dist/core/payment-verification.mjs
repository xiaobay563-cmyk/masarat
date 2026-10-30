// Local-only reconciliation. This never represents a bank response or moves real funds.
export function reconcile(s,rows,day){
 const issues=[],seen=new Set(),matched=new Set(),add=(kind,reference)=>issues.push({kind,reference});
 const local=[...s.payments.filter(p=>p.status==='captured').map(p=>({...p,type:'payment'})),...s.refunds.filter(r=>r.status==='completed').map(r=>({...r,type:'refund',currency:'OMR'}))];
 for(const r of rows){
  if(!r.reference){add('missing-reference',r.localId||'');continue;}
  if(seen.has(r.reference)){add('duplicate-reference',r.reference);continue;}seen.add(r.reference);
  const x=local.find(x=>x.id===r.localId&&x.type===r.type);
  if(!x){add('unmatched-statement',r.reference);continue;}
  if(matched.has(x.id))add('duplicate-local',x.id);matched.add(x.id);
  if(x.amountBaisa!==r.amountBaisa||r.currency!=='OMR')add('amount-currency-mismatch',x.id);

 }
 for(const x of local){if(!s.orders.some(o=>o.id===x.orderId))add('orphan-payment',x.id);if(x.type==='refund'&&!s.payments.some(p=>p.id===x.paymentId&&p.orderId===x.orderId&&p.status==='captured'))add('orphan-refund',x.id);}
 for(const x of local.filter(x=>new Date(Date.parse(x.at||x.created)+4*3600000).toISOString().slice(0,10)===day))if(!matched.has(x.id))add('missing-statement',x.id);
 for(const x of s.payments.filter(x=>x.status==='pending_verification'))add('pending-verification',x.id);
 return issues;
}
export function paymentVerification(c){const {s,a,p,now,id,check,text,integer,enumOf,get,admin,emit}=c;
 switch(c.type){
 case 'payment.verify.simulate':{
  admin(a);check(s.mode==='demo'&&p.testMode===true,'simulation-only');const payment=get(s,'payments',p.id),o=get(s,'orders',payment.orderId);
  check(payment.status==='pending_verification'&&o.status==='accepted','invalid-transition');check(p.amountBaisa===payment.amountBaisa&&p.currency===payment.currency&&o.priceBaisa===payment.amountBaisa,'payment-mismatch');
  const reference=text(p.reference,200);check(!s.payments.some(x=>x.id!==payment.id&&x.reference===reference),'reference-exists');payment.reference=reference;payment.status=enumOf(p.status,['captured','failed']);payment.initiatedAt=payment.at;payment.at=now;payment.verifiedAt=now;payment.verifiedBy=a.id;emit(o.customerId,'payment-'+payment.status,o.id);return {id:payment.id};
 }
 case 'reconciliation.run':{
  admin(a);check(s.mode==='demo'&&p.testMode===true,'simulation-only');check(/^\d{4}-\d\d-\d\d$/.test(p.day)&&Number.isFinite(Date.parse(p.day))&&new Date(p.day).toISOString().slice(0,10)===p.day,'invalid-date');
  check(Array.isArray(p.rows)&&p.rows.length<=10000,'invalid-statement');
  const rows=p.rows.map(r=>({type:enumOf(r.type,['payment','refund']),localId:typeof r.localId==='string'?r.localId.slice(0,200):'',reference:typeof r.reference==='string'?r.reference.slice(0,200):'',amountBaisa:integer(r.amountBaisa),currency:text(r.currency,3)}));
  const record={id:id('reconciliation'),day:p.day,at:now,by:a.id,source:text(p.source,200),rows,issues:reconcile(s,rows,p.day),test:true};s.reconciliations.push(record);return {id:record.id,issues:record.issues.length};
 }
 default:return null;
 }
}
