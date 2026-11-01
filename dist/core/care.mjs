export function consentValid(s,o,now){
 const c=o.consent;
 return !!c&&!c.revokedAt&&s.users.some(u=>u.id===o.customerId&&u.adult&&!u.disabled)&&s.relationships.some(r=>r.parentId===o.customerId&&r.childId===o.beneficiaryId&&r.status==='verified')&&(!c.scope||c.scope.listingId===o.listingId&&c.scope.kind===o.kind&&c.scope.start<=o.start&&c.scope.end>=o.end&&c.scope.end>now);
}
export function consentSnapshot(guardianId,l,start,end,at){return {guardianId,at,scope:{listingId:l.id,kind:l.kind,start,end}};}
export const minorTemplates={help:'أحتاج مساعدة من ولي أمري.',late:'قد أتأخر عن الموعد؛ يرجى التواصل مع ولي أمري.',pickup:'أنا عند نقطة الالتقاء؛ يلزم تحقق الاستلام المعتاد.'};
export function ticketDeadline(t,now){if(!t.sla||t.status==='resolved')return [];const due=[];if(!t.sla.respondedAt&&t.sla.responseBy<=now&&!t.sla.responseEscalatedAt)due.push('response');if(t.sla.resolveBy<=now&&!t.sla.resolutionEscalatedAt)due.push('resolution');return due;}
export function ticketSla(s,o,now,priority){const policy=(s.supportPolicies||[]).find(p=>p.providerId===o.providerId)||{responseMinutes:1440,resolutionMinutes:4320};return {assigneeId:o.providerId,responseBy:new Date(Date.parse(now)+(priority==='urgent'?Math.min(60,policy.responseMinutes):policy.responseMinutes)*60000).toISOString(),resolveBy:new Date(Date.parse(now)+policy.resolutionMinutes*60000).toISOString(),policy:structuredClone(policy),assignedAt:now};}
export function careCommand(c){const {s,a,p,now,id,check,text,integer,get,owner,admin,emit}=c;
 switch(c.type){
 case 'guardian.revokeOrder':
 case 'guardian.renewOrder':{
  const o=get(s,'orders',p.id);owner(a,o.customerId);check(o.consent&&['requested','accepted','in_progress'].includes(o.status),'consent-order-required');const reason=text(p.reason,1000);
  o.consentHistory??=[];o.consentHistory.push(structuredClone(o.consent));
  if(c.type==='guardian.revokeOrder'){check(!o.consent.revokedAt,'already-revoked');o.consent.revokedAt=now;o.consent.reason=reason;}
  else {check(['requested','accepted'].includes(o.status)&&o.end>now,'invalid-transition');check(p.confirmed===true&&s.relationships.some(r=>r.parentId===a.id&&r.childId===o.beneficiaryId&&r.status==='verified'),'guardian-consent-required');o.consent=consentSnapshot(a.id,get(s,'listings',o.listingId),o.start,o.end,now);o.consent.reason=reason;}
  for(const uid of new Set([o.providerId,o.driverId,a.id]))emit(uid,c.type==='guardian.revokeOrder'?'guardian-consent-revoked':'guardian-consent-renewed',o.id);
  return {id:o.id};
 }
 case 'message.template':{
  const o=get(s,'orders',p.orderId);check(o.beneficiaryId===a.id&&!a.adult,'minor-required');check(['requested','accepted','in_progress'].includes(o.status),'conversation-closed');check(consentValid(s,o,now),'guardian-consent-required');check(Object.hasOwn(minorTemplates,p.template),'invalid-template');
  check(!s.messageBlocks.some(b=>b.active&&[o.customerId,o.providerId].includes(b.by)&&[o.customerId,o.providerId].includes(b.targetId)),'conversation-blocked');
  const m={id:id('message'),orderId:o.id,senderId:a.id,text:minorTemplates[p.template],template:p.template,guardianId:o.customerId,at:now};s.messages.push(m);emit(o.customerId,'minor-template',o.id);emit(o.providerId,'minor-template',o.id);return {id:m.id};
 }
 case 'support.policy':{
  admin(a);const provider=get(s,'providers',p.providerId);check(provider.kind==='sakani','housing-required');const responseMinutes=integer(p.responseMinutes,1,10080),resolutionMinutes=integer(p.resolutionMinutes,responseMinutes,43200);
  const policy={providerId:provider.id,responseMinutes,resolutionMinutes,reason:text(p.reason,1000),updatedAt:now,updatedBy:a.id};const old=s.supportPolicies.find(x=>x.providerId===provider.id);if(old)Object.assign(old,policy);else s.supportPolicies.push(policy);return {id:provider.id};
 }
 case 'ticket.assign':{
  const t=get(s,'tickets',p.id),o=get(s,'orders',t.orderId);check(a.role==='admin'||a.id===o.providerId,'operator-required');check(t.status!=='resolved'&&t.sla,'sla-required');const assignee=get(s,'users',p.assigneeId);check(!assignee.disabled&&(assignee.id===o.providerId||assignee.role==='admin'),'invalid-assignee');
  t.assignmentHistory??=[];t.assignmentHistory.push({assigneeId:t.sla.assigneeId,at:now,by:a.id,reason:text(p.reason,1000)});t.sla.assigneeId=assignee.id;t.sla.assignedAt=now;emit(assignee.id,'ticket-assigned',t.id);return {id:t.id};
 }
 case 'ticket.checkDeadlines':{
  check(a.role==='admin'||s.providers.some(x=>x.id===a.id),'operator-required');let count=0;
  for(const t of s.tickets){const o=s.orders.find(o=>o.id===t.orderId);if(!o||!(a.role==='admin'||a.id===o.providerId))continue;for(const phase of ticketDeadline(t,now)){
   t.sla[phase==='response'?'responseEscalatedAt':'resolutionEscalatedAt']=now;t.escalations??=[];t.escalations.push({phase,at:now,by:a.id});
   for(const uid of new Set([o.customerId,o.providerId,t.sla.assigneeId,...s.users.filter(u=>u.role==='admin'&&!u.disabled).map(u=>u.id)]))emit(uid,'ticket-overdue-'+phase,t.id);count++;
  }}return {id:'ticket-deadlines',count};
 }
 default:return null;
 }
}
