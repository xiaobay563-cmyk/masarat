import {unitLineage,unitsConflict} from './housing-units.mjs';
export const externalActive=r=>['reserved','checked_in'].includes(r.status);
export function externalBalance(r,component){return (r.entries||[]).filter(e=>e.component===component).reduce((n,e)=>n+(e.direction==='received'?e.amountBaisa:-e.amountBaisa),0);}
export function externalObligations(s,userId){return (s.externalBookings||[]).some(r=>r.ownerId===userId&&(externalActive(r)||externalBalance(r,'deposit')>0));}
export function externalHousing(c){const {s,a,p,now,id,check,text,integer,date,enumOf,get,owner,providerReady}=c;
 if(!c.type.startsWith('external.'))return null;
 const existing=p.id?get(s,'externalBookings',p.id):null;if(existing)owner(a,existing.ownerId);
 if(c.type==='external.save'){
  providerReady(a.id);if(existing){check(externalActive(existing),'invalid-transition');check(p.expectedVersion===existing.version,'version-conflict');}
  const resource=get(s,'resources',p.resourceId);owner(a,resource.ownerId);check(['room','bed'].includes(resource.type),'housing-required');
  const start=date(p.start),end=date(p.end);check(end>start&&end>now&&(!existing?start>=now:true),'invalid-period');
  if(existing?.status==='checked_in')check(start===existing.start&&resource.id===existing.resourceId,'occupied-unit-locked');
  const quantity=integer(p.quantity,1,resource.capacity);check(unitLineage(s.resources,resource.id).every(r=>r.status==='available'&&r.expires>end),'resource-unavailable');
  const overlap=r=>r.start<end&&start<r.end;
  check(!s.orders.some(o=>o.resourceId&&!['cancelled','rejected'].includes(o.status)&&unitsConflict(s.resources,o.resourceId,resource.id)&&overlap(o)),'assignment-conflict');
  check(!s.blocks.some(b=>!(existing&&b.externalId===existing.id)&&b.status==='active'&&unitsConflict(s.resources,b.resourceId,resource.id)&&overlap(b)),'resource-blocked');
  // Check records as well as their linked blocks to fail closed on an inconsistent import.
  check(!s.externalBookings.some(r=>r.id!==existing?.id&&externalActive(r)&&unitsConflict(s.resources,r.resourceId,resource.id)&&overlap(r)),'assignment-conflict');
  const rentBaisa=integer(p.rentBaisa),depositBaisa=integer(p.depositBaisa);
  if(existing)check(rentBaisa>=externalBalance(existing,'rent')&&depositBaisa>=externalBalance(existing,'deposit'),'below-recorded-receipts');
  const reference=text(p.reference,100);check(!s.externalBookings.some(r=>r.id!==existing?.id&&r.ownerId===a.id&&r.reference===reference),'reference-exists');
  const values={resourceId:resource.id,start,end,quantity,rentBaisa,depositBaisa,reference,guestLabel:text(p.guestLabel,150),source:text(p.source,150)};
  let r=existing;if(r){r.history.push({at:now,by:a.id,action:'amended',previous:{resourceId:r.resourceId,start:r.start,end:r.end,quantity:r.quantity,rentBaisa:r.rentBaisa,depositBaisa:r.depositBaisa,reference:r.reference,guestLabel:r.guestLabel,source:r.source},reason:text(p.reason,1000)});Object.assign(r,values);r.version++;}else{r={id:id('external'),ownerId:a.id,...values,status:'reserved',version:1,created:now,entries:[],history:[]};s.externalBookings.push(r);}
  let block=s.blocks.find(b=>b.externalId===r.id);if(!block){block={id:id('external-block'),externalId:r.id,ownerId:a.id};s.blocks.push(block);}Object.assign(block,{resourceId:r.resourceId,start,end,status:'active',reason:'حجز خارجي '+reference});return {id:r.id};
 }
 check(existing,'not-found');const r=existing;check(p.expectedVersion===r.version,'version-conflict');
 if(c.type==='external.recordMoney'){
  const component=enumOf(p.component,['rent','deposit']),direction=enumOf(p.direction,['received','refunded']),amountBaisa=integer(p.amountBaisa,1),reference=text(p.reference,150),balance=externalBalance(r,component);
  check(!s.externalBookings.some(b=>b.ownerId===a.id&&b.entries.some(e=>e.reference===reference)),'reference-exists');
  if(direction==='received'){check(externalActive(r),'invalid-transition');check(balance+amountBaisa<=(component==='rent'?r.rentBaisa:r.depositBaisa),'amount-exceeds-due');}else check(amountBaisa<=balance,'refund-exceeds-recorded');
  r.entries.push({id:id('external-entry'),component,direction,amountBaisa,reference,note:text(p.note,1000),at:now,by:a.id,manual:true});r.version++;return {id:r.id};
 }
 if(c.type==='external.transition'){
  const next=enumOf(p.status,['checked_in','checked_out','cancelled']);check(({reserved:['checked_in','cancelled'],checked_in:['checked_out']})[r.status]?.includes(next),'invalid-transition');
  if(next==='checked_in'){providerReady(a.id);check(now>=r.start&&now<r.end,'outside-order-period');check(unitLineage(s.resources,r.resourceId).every(x=>x.status==='available'&&x.expires>r.end),'resource-unavailable');}
  r.history.push({at:now,by:a.id,action:next,reason:text(p.reason,1000)});r.status=next;r.version++;
  if(!externalActive(r))for(const block of s.blocks.filter(b=>b.externalId===r.id))block.status='cancelled';return {id:r.id};
 }
 return null;
}
