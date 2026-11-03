import {serviceCatalog} from './service-catalog.mjs';
import {canReadDocument} from './document-access.mjs';
export function unresolvedDispute(s,orderId){return (s.disputes||[]).some(d=>d.orderId===orderId&&d.status!=='settled');}
export function governance(c){
 const {s,a,p,now,id,check,text,integer,date,enumOf,get,owner,admin,providerReady,emit}=c;
 const mine=o=>check([o.customerId,o.providerId].includes(a.id),'not-participant');
 const evidence=(ids,o)=>{check(Array.isArray(ids)&&ids.length<=10,'invalid-evidence');for(const documentId of ids)check(s.documents.some(d=>d.id===documentId&&d.orderId===o.id&&d.ownerId===a.id&&d.purpose==='order'&&['approved_demo','approved'].includes(d.status))&&canReadDocument(s,a.id,documentId),'document-not-cleared');return [...new Set(ids)];};
 const deposit=o=>{const contract=s.contracts.find(x=>x.orderId===o.id&&x.deposit);return contract?{d:contract.deposit,contract}: {d:o.rentalDeposit};};
 switch(c.type){
 case 'inspection.record':{
  admin(a);const l=get(s,'listings',p.id);check(l.kind==='sakani','housing-required');
  const inspectedAt=date(p.inspectedAt),expires=date(p.expires);check(inspectedAt<=now&&expires>now&&expires>inspectedAt,'invalid-period');
  const record={id:id('inspection'),listingId:l.id,listingVersion:l.version,inspector:text(p.inspector,150),authority:text(p.authority,150),reference:text(p.reference,200),inspectedAt,expires,recordedBy:a.id,status:'active',test:true};
  for(const old of s.inspections.filter(x=>x.listingId===l.id&&x.status==='active'))old.status='superseded';
  s.inspections.push(record);return {id:record.id};
 }
 case 'inspection.revoke':{admin(a);const r=get(s,'inspections',p.id);check(r.status==='active','invalid-transition');r.status='revoked';r.reason=text(p.reason,500);return {id:r.id};}
 case 'absence.configure':{
  const l=get(s,'listings',p.id);owner(a,l.providerId);providerReady(a.id);const spec=serviceCatalog.find(x=>x.code===l.serviceCode);check(l.kind==='aoun'&&!spec?.delivery&&!spec?.asset&&l.stock==null,'appointment-required');
  check(!s.orders.some(o=>o.listingId===l.id&&!['cancelled','rejected','completed'].includes(o.status)),'listing-has-active-orders');
  l.absencePolicy={graceMinutes:integer(p.graceMinutes,0,120),feeBaisa:integer(p.feeBaisa,0,l.priceBaisa),notice:text(p.notice,1000)};l.version++;l.status='pending';return {id:l.id};
 }
 case 'absence.report':{
  const o=get(s,'orders',p.orderId);mine(o);check(o.kind==='aoun'&&get(s,'listings',o.listingId).stock==null&&!o.requiresDelivery&&!o.requiresAsset&&o.status==='accepted','appointment-required');
  check(!o.absence||o.absence.status==='withdrawn','absence-exists');if(o.absence){o.absenceHistory??=[];o.absenceHistory.push(structuredClone(o.absence));}const policy=o.terms.absencePolicy||{graceMinutes:15,feeBaisa:0};
  check(Date.parse(now)>=Date.parse(o.start)+policy.graceMinutes*60000,'absence-too-early');
  check(!s.tickets.some(t=>t.orderId===o.id&&t.status!=='resolved'),'open-dispute');
  o.absence={id:id('absence'),status:'pending',reporterId:a.id,reviewerId:a.id===o.customerId?o.providerId:o.customerId,absentParty:a.id===o.customerId?'provider':'customer',feeBaisa:a.id===o.customerId?0:Math.min(o.priceBaisa,policy.feeBaisa*o.quantity),reason:text(p.reason,1000),evidenceIds:evidence(p.evidenceIds||[],o),created:now};
  emit(o.absence.reviewerId,'absence-reported',o.id);return {id:o.id};
 }
 case 'absence.withdraw':{
  const o=get(s,'orders',p.orderId),r=o.absence;check(r&&['pending','disputed'].includes(r.status)&&o.status==='accepted','invalid-transition');owner(a,r.reporterId);check(p.absenceId===r.id,'version-conflict');r.status='withdrawn';r.withdrawalReason=text(p.reason,1000);r.withdrawnAt=now;
  for(const t of s.tickets.filter(t=>t.absenceId===r.id&&t.status!=='resolved')){t.status='resolved';t.replies.push({by:a.id,at:now,text:'سحب بلاغ الغياب: '+r.withdrawalReason});}emit(r.reviewerId,'absence-withdrawn',o.id);return {id:o.id};
 }
 case 'absence.decide':{
  const o=get(s,'orders',p.orderId),r=o.absence;check(r?.status==='pending'&&o.status==='accepted','invalid-transition');owner(a,r.reviewerId);check(p.absenceId===r.id,'version-conflict');
  r.response=text(p.reason,1000);r.decidedAt=now;
  if(enumOf(p.decision,['accepted','rejected'])==='rejected'){
   r.status='disputed';const t={id:id('absence-ticket'),orderId:o.id,authorId:a.id,kind:'complaint',priority:'normal',text:'اعتراض على الغياب: '+r.response,status:'open',created:now,replies:[],absenceId:r.id};s.tickets.push(t);emit(o.providerId,'ticket-open',t.id);return {id:o.id};
  }
  check(!s.tickets.some(t=>t.orderId===o.id&&t.status!=='resolved'),'open-dispute');r.status='accepted';o.status='cancelled';o.cancellationFeeBaisa=r.feeBaisa;o.reason='غياب مقبول من الطرفين';o.history.push({status:'cancelled',at:now,actorId:a.id});
  const paid=s.payments.find(x=>x.orderId===o.id&&x.status==='captured');if(paid&&paid.amountBaisa>r.feeBaisa)s.refunds.push({id:id('absence-refund'),orderId:o.id,paymentId:paid.id,amountBaisa:paid.amountBaisa-r.feeBaisa,status:'requested',created:now,reason:o.reason});
  emit(r.reporterId,'absence-accepted',o.id);return {id:o.id};
 }
 case 'dispute.open':{
  const o=get(s,'orders',p.orderId);mine(o);const {d}=deposit(o);check(d?.status==='held'&&d.proposal?.status==='rejected','rejected-deposit-required');check(!unresolvedDispute(s,o.id),'dispute-exists');
  const r={id:id('dispute'),orderId:o.id,customerId:o.customerId,providerId:o.providerId,openedBy:a.id,reason:text(p.reason,2000),status:'open',version:0,created:now,evidence:[{by:a.id,at:now,ids:evidence(p.evidenceIds||[],o),note:text(p.reason,2000)}],history:[]};
  s.disputes.push(r);emit(a.id===o.customerId?o.providerId:o.customerId,'dispute-opened',r.id);return {id:r.id};
 }
 case 'dispute.evidence':{
  const r=get(s,'disputes',p.id),o=get(s,'orders',r.orderId);mine(o);check(r.status==='open','invalid-transition');r.evidence.push({by:a.id,at:now,ids:evidence(p.evidenceIds||[],o),note:text(p.reason,2000)});return {id:r.id};
 }
 case 'dispute.assign':{
  admin(a);const r=get(s,'disputes',p.id),reviewer=get(s,'users',p.reviewerId);check(r.status==='open','invalid-transition');
  check(reviewer.role==='admin'&&!reviewer.disabled&&![r.customerId,r.providerId].includes(reviewer.id),'independent-reviewer-required');
  r.reviewerId=reviewer.id;r.assignmentReason=text(p.reason,1000);emit(reviewer.id,'dispute-assigned',r.id);return {id:r.id};
 }
 case 'dispute.propose':{
  const r=get(s,'disputes',p.id);admin(a);check(a.id===r.reviewerId&&![r.customerId,r.providerId].includes(a.id),'independent-reviewer-required');check(r.status==='open','invalid-transition');
  const o=get(s,'orders',r.orderId),{d,contract}=deposit(o);check(d?.status==='held','deposit-held');const deductionBaisa=integer(p.deductionBaisa,0,d.amountBaisa);if(!contract&&o.status!=='completed')check(deductionBaisa===0,'cancelled-rental-full-refund');
  r.version++;r.proposal={version:r.version,deductionBaisa,refundBaisa:d.amountBaisa-deductionBaisa,reason:text(p.reason,2000),by:a.id,at:now,acceptances:[]};r.status='proposed';
  emit(r.customerId,'dispute-proposed',r.id);emit(r.providerId,'dispute-proposed',r.id);return {id:r.id};
 }
 case 'dispute.decide':{
  const r=get(s,'disputes',p.id),o=get(s,'orders',r.orderId);mine(o);check(r.status==='proposed'&&p.expectedVersion===r.version,'version-conflict');const proposal=r.proposal;
  check(!proposal.acceptances.includes(a.id),'already-confirmed');const decision=enumOf(p.decision,['accepted','rejected']);
  if(decision==='rejected'){r.history.push({...structuredClone(proposal),rejectedBy:a.id,rejectedAt:now,reasonForRejection:text(p.reason,1000)});r.status='open';delete r.proposal;emit(r.reviewerId,'dispute-reopened',r.id);return {id:r.id};}
  check(s.mode==='demo'&&p.testMode===true,'simulation-only');
  check(!s.tickets.some(t=>t.orderId===o.id&&t.status!=='resolved'),'open-dispute');const {d}=deposit(o);check(d?.status==='held','deposit-held');proposal.acceptances.push(a.id);
  if(proposal.acceptances.length===2){d.proposalHistory??=[];if(d.proposal)d.proposalHistory.push(structuredClone(d.proposal));d.proposal={deductionBaisa:proposal.deductionBaisa,refundBaisa:proposal.refundBaisa,reason:proposal.reason,status:'accepted',disputeId:r.id,at:now};d.status='released_demo';d.releasedAt=now;r.status='settled';r.settledAt=now;}
  emit(a.id===o.customerId?o.providerId:o.customerId,'dispute-'+r.status,r.id);return {id:r.id};
 }
 default:return null;
 }
}
