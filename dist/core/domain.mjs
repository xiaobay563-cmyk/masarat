import {providerApproved,providerCovers,providerScope} from './provider-approval.mjs';
import {housingReady,housingPublic} from './housing-approval.mjs';
import {enforceDriverSafety,tripBusy} from './driver-safety.mjs';
import {discover} from './discovery.mjs';
import {contentBlocked} from './content-policy.mjs';
import {checkoutFingerprint} from './checkout.mjs';
import {busyDelivery} from './delivery-jobs.mjs';
import {publicationReady,checkedPublication} from './publication.mjs';
import {quoteLines,quoteAttachments} from './quotes.mjs';
import {externalActive,externalObligations} from './external-housing.mjs';
import {consentValid,consentSnapshot,ticketSla,ticketDeadline} from './care.mjs';
import {unresolvedDispute} from './service-governance.mjs';
import {activeHold,validPoint,distanceKm} from './transport.mjs';
import {unitLineage,unitsConflict,validateUnit} from './housing-units.mjs';
import {hasRentalHold} from './rental.mjs';
import {inventoryConfirmed} from './inventory.mjs';
import {canReadDocument} from './document-access.mjs';
import {calculatePrice} from './pricing.mjs';
import {serviceCatalog,validateServiceDetails} from './service-catalog.mjs';
import {postJournal} from './ledger.mjs';
import {initializeOperations,operations,operationView} from './operations.mjs';
/* Shared deterministic business rules. No network, device permissions, or credentials. */
export class DomainError extends Error { constructor(code){super(code);this.code=code;} }
const fail = code => {throw new DomainError(code);};
const check = (ok,code) => {if(!ok)fail(code);};
const text=(v,max=200)=>{check(typeof v==='string'&&v.trim().length>0&&v.trim().length<=max,'invalid-text');return v.trim();};
const integer=(v,min=0,max=100000000)=>{check(Number.isSafeInteger(v)&&v>=min&&v<=max,'invalid-number');return v;};
const date=v=>{check(typeof v==='string'&&/^\d{4}-\d\d-\d\dT/.test(v)&&Number.isFinite(Date.parse(v)),'invalid-date');return new Date(v).toISOString();};
const enumOf=(v,vs)=>{check(vs.includes(v),'invalid-option');return v;};
const get=(s,table,id)=>s[table].find(x=>x.id===id)||fail('not-found');
const overlaps=(a,b)=>a.start<b.end&&b.start<a.end;
const admin=a=>check(a.role==='admin','admin-required');
const owner=(a,id)=>check(a.id===id,'owner-required');
const participants=(o)=>[o.customerId,o.beneficiaryId,o.providerId,o.driverId].filter(Boolean);
const active=o=>!['cancelled','rejected'].includes(o.status);
export function emptyState(){return {schema:1,revision:0,users:[],providers:[],listings:[],resources:[],orders:[],relationships:[],reviews:[],tickets:[],messages:[],notifications:[],payments:[],refunds:[],ads:[],consents:[],audit:[],idempotency:[]};}
export function execute(input,actorId,command,clock=new Date().toISOString()){
 check(input?.schema===1,'schema-mismatch');
 const s=structuredClone(input),now=date(clock),a=get(s,'users',actorId);
 initializeOperations(s);
 s.seatHolds??=[];
 for(const k of ['subscriptions','settlements','documents','contracts'])s[k]??=[];
 check(!a.disabled,'account-disabled');check(command&&typeof command.type==='string','invalid-command');
 const p=command.payload||{},key=text(command.key,100),fingerprint=JSON.stringify({type:command.type,payload:p});
 const previous=s.idempotency.find(i=>i.actorId===a.id&&i.key===key);
 if(previous){check(previous.fingerprint===fingerprint,'idempotency-conflict');return {state:s,result:previous.result,replayed:true};}
 // Pending external-style results cannot be retried, cancelled or repriced until verified.
 enforceDriverSafety(s,a,command.type,check);
 const blockedPaymentCommands=['order.cancel','order.reschedule','quote.propose','quote.decide','coupon.apply','substitution.propose','substitution.decide','absence.report'];
 if(blockedPaymentCommands.includes(command.type))check(!s.payments.some(x=>x.orderId===(p.orderId||p.id)&&x.status==='pending_verification'),'payment-verification-required');
 const id=suffix=>`${s.revision+1}-${suffix}`;
 const emit=(userId,kind,entityId)=>{if(userId)s.notifications.push({id:id(`notice-${s.notifications.length}`),userId,kind,entityId,at:now,read:false});};
 const providerReady=providerId=>{const pr=get(s,'providers',providerId);check(pr.status==='approved','provider-not-approved');check(providerApproved(s,pr,now),'provider-profile-required');check(pr.documents.length>0&&pr.documents.every(d=>d.expires>now),'documents-expired');return pr;};
 const available=(listing,start,end,quantity,ignoreId)=>{
   check(start>=now&&end>start,'invalid-period');
   const bufferedEnd=new Date(Date.parse(end)+(listing.bufferMinutes||0)*60000).toISOString();
   check(listing.windows.some(w=>w.start<=start&&w.end>=bufferedEnd),'outside-availability');
   const bookings=s.orders.filter(o=>o.id!==ignoreId&&o.listingId===listing.id&&active(o)&&!(o.status==='requested'&&o.acceptBy&&o.acceptBy<=now)).map(o=>({...o,end:new Date(Date.parse(o.end)+(o.terms.bufferMinutes||0)*60000).toISOString()})).filter(o=>overlaps({start,end:bufferedEnd},o));
   // Peak load, not the sum of disjoint overlapping reservations.
   const events=[[start,quantity],[bufferedEnd,-quantity]];
   for(const h of s.seatHolds.filter(h=>h.listingId===listing.id&&activeHold(h,now)&&overlaps({start,end:bufferedEnd},h)))events.push([h.start,h.quantity],[h.end,-h.quantity]);
   for(const o of bookings){events.push([o.start,o.quantity],[o.end,-o.quantity]);}
   events.sort((x,y)=>x[0].localeCompare(y[0])||x[1]-y[1]);
   let load=0;for(const [t,delta] of events){load+=delta;check(load<=listing.capacity,'capacity-exceeded');}
 };
 const orderParticipant=o=>check(participants(o).includes(a.id)||a.role==='admin','not-participant');
 let result;
 switch(command.type){
 case 'identity.ageReview':{admin(a);const u=get(s,'users',p.id);check(a.id!==u.id,'self-approval');check(typeof p.adult==='boolean','invalid-option');u.adult=p.adult;u.ageReview={by:a.id,at:now,reference:text(p.evidenceReference,200)};result={id:u.id};break;}
 case 'provider.submit':{
   check(['provider','teacher','landlord','owner','driver'].includes(a.role),'provider-role-required');
   const documents=p.documents;check(Array.isArray(documents)&&documents.length>0&&documents.length<=12,'documents-required');
   const docs=documents.map(d=>({kind:text(d.kind,60),reference:text(d.reference,150),expires:date(d.expires)}));
   check(docs.every(d=>d.expires>now),'documents-expired');
   const old=s.providers.find(x=>x.id===a.id);check(!old||old.status!=='pending','already-pending');
   const record={id:a.id,name:a.name,sampleOnly:false,kind:enumOf(p.kind,['aoun','darb','sakani']),documents:docs,status:'pending',submitted:now};
   if(old)Object.assign(old,record);else s.providers.push(record);for(const r of s.providerProfiles.filter(r=>r.providerId===a.id&&r.status!=='superseded'))r.status='superseded';for(const l of s.listings.filter(l=>l.providerId===a.id))l.status='paused';result={id:a.id};break;
 }
 case 'provider.review':{
   admin(a);const pr=get(s,'providers',p.id);check(pr.id!==a.id,'self-approval');
   enumOf(p.decision,['approved','rejected','suspended']);check(p.decision==='suspended'||pr.status==='pending','invalid-transition');
   if(p.decision==='approved'){check(pr.documents.every(d=>d.expires>now),'documents-expired');check(providerApproved(s,pr,now),'provider-profile-required');}
   Object.assign(pr,{status:p.decision,reason:text(p.reason,500),reviewer:a.id,reviewed:now});
   if(p.decision!=='approved')for(const l of s.listings.filter(x=>x.providerId===pr.id))l.status='paused';
   emit(pr.id,'provider-'+p.decision,pr.id);result={id:pr.id};break;
 }
 case 'listing.save':{
   const pr=providerReady(a.id);const old=p.id?get(s,'listings',p.id):null;if(old)owner(a,old.providerId);
   const kind=enumOf(p.kind,['aoun','darb','sakani']);check(kind===pr.kind,'wrong-provider-kind');
   check(Array.isArray(p.windows)&&p.windows.length>0&&p.windows.length<=90,'availability-required');
   const windows=p.windows.map(w=>({start:date(w.start),end:date(w.end)}));check(windows.every(w=>w.end>w.start&&w.end>now),'invalid-period');
   const capacity=integer(p.capacity,1,100),record={id:old?.id||id('listing'),providerId:a.id,kind,sampleOnly:false,title:text(p.title,120),description:text(p.description,2000),area:text(p.area,100),priceBaisa:integer(p.priceBaisa),capacity,windows,status:'pending',version:(old?.version||0)+1,cancellationHours:integer(p.cancellationHours,0,168),cancellationFeeBaisa:integer(p.cancellationFeeBaisa),updated:now,catalogKey:p.catalogKey?text(p.catalogKey,60):null,purpose:kind==='sakani'&&p.purpose==='visit'?'visit':'service',bufferMinutes:kind==='aoun'?integer(p.bufferMinutes??0,0,1440):0,acceptanceMinutes:kind==='sakani'&&p.purpose==='visit'?integer(p.acceptanceMinutes??1440,1,10080):null};
   if(p.serviceCode){const spec=serviceCatalog.find(x=>x.code===p.serviceCode);check(spec&&spec.kind===kind,'invalid-service');check(s.servicePolicies.some(x=>x.code===spec.code&&x.providerId===a.id&&x.enabled),'service-not-authorized');record.serviceCode=spec.code;record.publication=p.publication?checkedPublication(spec.code,p.publication,check):(old?.serviceCode===spec.code?old.publication:null);record.stock=spec.stock?integer(p.stock,0,100000):null;}
   check(record.cancellationFeeBaisa<=record.priceBaisa,'fee-exceeds-price');
   if(old){check(!s.seatHolds.some(h=>h.listingId===old.id&&activeHold(h,now)),'listing-has-active-orders');check(!s.orders.some(o=>o.listingId===old.id&&active(o)&&!['completed'].includes(o.status)),'listing-has-active-orders');Object.assign(old,record);}else s.listings.push(record);
   result={id:record.id};break;
 }
 case 'listing.review':{
   admin(a);const l=get(s,'listings',p.id);check(l.status==='pending'||p.decision==='paused','invalid-transition');
   enumOf(p.decision,['active','rejected','paused']);if(p.decision==='active'){providerReady(l.providerId);check(providerScope(s,l),'provider-outside-hours-coverage');check(publicationReady(l),'publication-required');check(housingReady(s,l,now),'housing-approval-required');check(!contentBlocked(s,'listing',l.id),'content-restricted');if(l.serviceCode)check(s.servicePolicies.some(x=>x.code===l.serviceCode&&x.providerId===l.providerId&&x.enabled),'service-not-authorized');}
   Object.assign(l,{status:p.decision,reason:text(p.reason,500),reviewer:a.id});emit(l.providerId,'listing-'+p.decision,l.id);result={id:l.id};break;
 }
 case 'resource.save':{
   providerReady(a.id);const old=p.id?get(s,'resources',p.id):null;if(old)owner(a,old.ownerId);
   const r={id:old?.id||id('resource'),ownerId:a.id,type:enumOf(p.type,['vehicle','room','equipment','building','floor','bed']),label:text(p.label,100),capacity:integer(p.capacity,1,100),expires:date(p.expires),status:enumOf(p.status,['available','maintenance'])};
   validateUnit(s,a,p,r,old,check);check(!s.externalBookings.some(b=>externalActive(b)&&unitsConflict(s.resources,b.resourceId,r.id)),'resource-in-use');check(!s.orders.some(o=>o.resourceId&&unitsConflict(s.resources,o.resourceId,r.id)&&active(o)&&o.status!=='completed'),'resource-in-use');if(old)check(!s.resources.some(x=>x.parentId===old.id&&x.expires>r.expires),'unit-expiry-before-child');
   if(old)Object.assign(old,r);else s.resources.push(r);result={id:r.id};break;
 }
 case 'relationship.request':{
   check(a.role==='parent'&&a.adult===true,'guardian-required');const child=get(s,'users',p.childId);check(child.adult===false,'minor-required');
   check(!s.relationships.some(x=>x.parentId===a.id&&x.childId===child.id&&x.status!=='revoked'),'relationship-exists');
   const rel={id:id('relationship'),parentId:a.id,childId:child.id,status:'pending',evidence:text(p.evidence,150),created:now};s.relationships.push(rel);result={id:rel.id};break;
 }
 case 'relationship.review':{
   admin(a);const rel=get(s,'relationships',p.id);enumOf(p.decision,['verified','revoked']);check(rel.status==='pending'||p.decision==='revoked','invalid-transition');rel.status=p.decision;rel.reason=text(p.reason,500);result={id:rel.id};break;
 }
 case 'route.save':{
   const l=get(s,'listings',p.id);owner(a,l.providerId);providerReady(a.id);check(l.kind==='darb','transport-required');
   check(!s.orders.some(o=>o.listingId===l.id&&active(o)&&o.status!=='completed')&&!s.seatHolds.some(h=>h.listingId===l.id&&activeHold(h,now)),'listing-has-active-orders');
   check(validPoint(p.pickupPoint)&&validPoint(p.destinationPoint),'invalid-coordinates');
   check(distanceKm(p.pickupPoint,p.destinationPoint)>=0.05,'same-destination');
   check(Number.isFinite(p.radiusKm)&&p.radiusKm>=0.1&&p.radiusKm<=50,'invalid-radius');
   l.route={pickupPoint:p.pickupPoint,destinationPoint:p.destinationPoint,radiusKm:p.radiusKm};
   l.version++;l.status='pending';result={id:l.id};break;
 }
 case 'seat.release':{
   const h=get(s,'seatHolds',p.id);owner(a,h.customerId);check(activeHold(h,now),'hold-expired');
   h.status='released';result={id:h.id};break;
 }
 case 'seat.confirm':{
   const h=get(s,'seatHolds',p.id);owner(a,h.customerId);check(activeHold(h,now),'hold-expired');
   check(get(s,'listings',h.listingId).version===h.listingVersion,'price-changed');
   h.status='consuming';
   const out=execute(s,a.id,{type:'order.create',payload:h.payload,key:'confirm-'+h.id},now);
   Object.assign(s,out.state);const saved=get(s,'seatHolds',h.id);saved.status='confirmed';saved.orderId=out.result.id;
   result={id:out.result.id};break;
 }
 case 'seat.hold':
 case 'order.create':{
   check(['student','teacher','parent'].includes(a.role)||a.role==='landlord'&&a.adult&&s.listings.some(l=>l.id===p.listingId&&l.kind==='aoun'),'customer-required');
   const l=get(s,'listings',p.listingId);check(l.status==='active','listing-unavailable');check(publicationReady(l),'publication-required');check(housingReady(s,l,now),'housing-approval-required');check(!contentBlocked(s,'listing',l.id),'content-restricted');providerReady(l.providerId);
   const details=validateServiceDetails(s,a,l,p.details,check),spec=serviceCatalog.find(x=>x.code===l.serviceCode);
   const beneficiary=get(s,'users',p.beneficiaryId||a.id);
   if(!beneficiary.adult){check(a.adult===true&&s.relationships.some(r=>r.parentId===a.id&&r.childId===beneficiary.id&&r.status==='verified'),'guardian-consent-required');check(l.kind!=='sakani','minor-housing-disabled');check(p.guardianConsent===true,'guardian-consent-required');}
   else owner(a,beneficiary.id);
   const start=date(p.start),end=date(p.end),quantity=integer(p.quantity,1,l.capacity);available(l,start,end,quantity);check(providerCovers(s,l,start,end),'provider-outside-hours-coverage');
   if(l.kind==='darb'){
     text(p.pickup,150);text(p.destination,150);check(p.pickup!==p.destination,'same-destination');
     if(l.route){
       check(validPoint(p.pickupPoint)&&validPoint(p.destinationPoint),'invalid-coordinates');
       check(distanceKm(p.pickupPoint,p.destinationPoint)>=0.05,'same-destination');
       check(distanceKm(p.pickupPoint,l.route.pickupPoint)<=l.route.radiusKm&&distanceKm(p.destinationPoint,l.route.destinationPoint)<=l.route.radiusKm,'outside-route');
     }
   }
   if(command.type==='seat.hold'){
     check(l.kind==='darb','transport-required');
     check(!s.seatHolds.some(h=>h.customerId===a.id&&h.listingId===l.id&&activeHold(h,now)),'hold-exists');
     const expires=new Date(Math.min(Date.parse(start),Date.parse(now)+300000)).toISOString();check(expires>now,'invalid-period');
     const priceBaisa=integer(calculatePrice(l,{quantity,start,end,details}));
     check(p.expectedPriceBaisa===priceBaisa,'price-changed');
     const h={id:id('hold'),listingId:l.id,listingVersion:l.version,customerId:a.id,quantity,start,end,expires,status:'held',priceBaisa,payload:{...p,start,end,quantity,details,expectedPriceBaisa:priceBaisa}};
     s.seatHolds.push(h);result={id:h.id,expires};break;
   }
   if(spec?.stock)check(s.orders.filter(x=>x.listingId===l.id&&!['cancelled','rejected'].includes(x.status)).reduce((n,x)=>n+x.quantity,0)+quantity<=l.stock,'stock-exhausted');
   const priceBaisa=integer(calculatePrice(l,{quantity,start,end,details}));if(l.printPricing||l.housingTerms||p.expectedPriceBaisa!==undefined)check(p.expectedPriceBaisa===priceBaisa,'price-changed');const o={id:id('order'),customerId:a.id,beneficiaryId:beneficiary.id,providerId:l.providerId,listingId:l.id,kind:l.kind,purpose:l.purpose||'service',title:l.title,start,end,quantity,priceBaisa,status:'requested',created:now,history:[{status:'requested',at:now,actorId:a.id}],terms:{absencePolicy:l.absencePolicy?structuredClone(l.absencePolicy):null,bufferMinutes:l.bufferMinutes||0,listingVersion:l.version,cancellationHours:l.cancellationHours,cancellationFeeBaisa:l.cancellationFeeBaisa*quantity},consent:beneficiary.adult?null:consentSnapshot(a.id,l,start,end,now),riders:l.kind==='darb'?Array.from({length:quantity},(_,i)=>({id:String(i+1),boarded:false,delivered:false})):[]};
   if(l.kind==='darb'){o.pickup=text(p.pickup,150);o.destination=text(p.destination,150);if(validPoint(p.pickupPoint)&&validPoint(p.destinationPoint)){o.pickupPoint=structuredClone(p.pickupPoint);o.destinationPoint=structuredClone(p.destinationPoint);}o.routeSnapshot=l.route?structuredClone(l.route):null;check(o.pickup!==o.destination,'same-destination');}
   o.rentalDepositBaisa=l.serviceCode==='A06'?(l.rentalDepositBaisa||0):0;o.serviceCode=l.serviceCode||null;o.details=details;o.requiresDelivery=spec?.delivery===true;o.requiresAsset=spec?.asset===true;
   if(o.kind==='sakani'&&o.purpose==='visit')o.acceptBy=new Date(Math.min(Date.parse(start),Date.parse(now)+(l.acceptanceMinutes||1440)*60000)).toISOString();
   o.pricingSnapshot={disclosure:l.financialDisclosure?structuredClone(l.financialDisclosure):null,printPricing:l.printPricing||null,housingCosts:l.housingCosts?structuredClone(l.housingCosts):null,housingTerms:l.housingTerms||null};
   o.customerNote=typeof p.note==='string'?p.note.slice(0,1000):'';s.orders.push(o);emit(o.providerId,'order-requested',o.id);result={id:o.id};break;
 }
 case 'quote.propose':{
   const o=get(s,'orders',p.id);check(!o.maintenanceTicketId,'maintenance-price-locked');check(!o.coupon&&!s.invoices.some(x=>x.orderId===o.id),'price-locked');check(!s.contracts.some(c=>c.orderId===o.id&&['proposed','accepted'].includes(c.status)),'contract-lock');owner(a,o.providerId);providerReady(a.id);check(['requested','accepted'].includes(o.status),'invalid-transition');check(!s.payments.some(x=>x.orderId===o.id&&x.status==='pending_verification'),'payment-verification-required');check(!s.payments.some(x=>x.orderId===o.id&&x.status==='captured'),'already-paid');
   check(!o.quote||o.quote.status!=='pending'||o.quote.expires<=now,'quote-pending');
   const lines=p.lines?quoteLines(p.lines,check,text,integer):[{code:'base',label:text(p.description,1000),quantity:1,unitBaisa:integer(p.amountBaisa),totalBaisa:integer(p.amountBaisa),optional:false}];
   const amountBaisa=integer(lines.reduce((n,l)=>n+l.totalBaisa,0)),expires=date(p.expires);check(expires>now,'invalid-period');
   o.quoteHistory??=[];if(o.quote)o.quoteHistory.push(structuredClone(o.quote));o.quote={structured:!!p.lines,version:(o.quote?.version||0)+1,lines,attachmentIds:quoteAttachments(s,a,o,p.attachmentIds||[],check),amountBaisa,description:text(p.description,1000),status:'pending',at:now,expires};
   emit(o.customerId,'quote-proposed',o.id);result={id:o.id};break;
 }
 case 'quote.withdraw':{const o=get(s,'orders',p.id);owner(a,o.providerId);check(o.quote?.status==='pending','quote-unavailable');check(p.expectedVersion===o.quote.version,'version-conflict');o.quote.status='withdrawn';o.quote.withdrawalReason=text(p.reason,1000);o.quote.withdrawnAt=now;emit(o.customerId,'quote-withdrawn',o.id);result={id:o.id};break;}
 case 'quote.decide':{
   const o=get(s,'orders',p.id);owner(a,o.customerId);check(['requested','accepted'].includes(o.status)&&o.quote?.status==='pending'&&o.quote.expires>now,'quote-unavailable');
   if(o.quote.structured||o.quote.lines?.some(l=>l.optional)||p.expectedVersion!==undefined)check(p.expectedVersion===o.quote.version,'version-conflict');
   check(!s.payments.some(x=>x.orderId===o.id&&x.status==='pending_verification'),'payment-verification-required');check(!s.payments.some(x=>x.orderId===o.id&&x.status==='captured'),'already-paid');o.quote.status=enumOf(p.decision,['accepted','rejected']);o.quote.decided=now;
   if(p.decision==='accepted'){
    const optional=(o.quote.lines||[]).filter(l=>l.optional);check(!optional.length||Array.isArray(p.selectedCodes),'quote-selection-required');const selected=p.selectedCodes||[];check(new Set(selected).size===selected.length&&selected.every(code=>optional.some(l=>l.code===code)),'invalid-quote-selection');
    for(const doc of o.quote.attachmentIds||[])check(s.documents.some(d=>d.id===doc&&['approved_demo','approved'].includes(d.status)),'document-not-cleared');
    o.quote.selectedCodes=selected;o.quote.acceptedAmountBaisa=o.quote.lines?integer(o.quote.lines.filter(l=>!l.optional||selected.includes(l.code)).reduce((n,l)=>n+l.totalBaisa,0)):o.quote.amountBaisa;
    o.priceBaisa=o.quote.acceptedAmountBaisa;o.terms.cancellationFeeBaisa=Math.min(o.terms.cancellationFeeBaisa,o.priceBaisa);o.quote.acceptedBy=a.id;
   }
   emit(o.providerId,'quote-'+p.decision,o.id);result={id:o.id};break;
 }
 case 'contract.create':{
   const o=get(s,'orders',p.orderId);owner(a,o.providerId);providerReady(a.id);
   check(o.kind==='sakani'&&o.purpose!=='visit'&&o.status==='accepted','invalid-transition');
   check(o.resourceId,'assignment-required');check(!s.contracts.some(c=>c.orderId===o.id&&!['rejected','void'].includes(c.status)),'contract-exists');
   check(!o.quote||o.quote.status!=='pending','quote-pending');
   const c={id:id('contract'),orderId:o.id,customerId:o.customerId,providerId:o.providerId,status:'proposed',terms:text(p.terms,10000),depositBaisa:integer(p.depositBaisa),snapshot:{start:o.start,end:o.end,priceBaisa:o.priceBaisa,quantity:o.quantity,resourceId:o.resourceId||null},created:now,providerAcceptedAt:now,test:true};
   if(o.pricingSnapshot?.housingTerms)check(c.depositBaisa===o.pricingSnapshot.housingTerms.depositBaisa,'deposit-changed');s.contracts.push(c);emit(o.customerId,'contract-proposed',c.id);result={id:c.id};break;
 }
 case 'contract.decide':{
   const c=get(s,'contracts',p.id),o=get(s,'orders',c.orderId);owner(a,c.customerId);check(c.status==='proposed'&&o.status==='accepted','invalid-transition');
   c.status=enumOf(p.decision,['accepted','rejected']);c.decidedAt=now;emit(c.providerId,'contract-'+c.status,c.id);result={id:c.id};break;
 }
 case 'contract.void':{
   const c=get(s,'contracts',p.id);owner(a,c.providerId);check(c.status==='proposed','invalid-transition');c.status='void';c.reason=text(p.reason,500);emit(c.customerId,'contract-void',c.id);result={id:c.id};break;
 }
 case 'deposit.simulate':{
   const c=get(s,'contracts',p.id),o=get(s,'orders',c.orderId);owner(a,c.customerId);check(s.mode==='demo'&&p.testMode===true,'simulation-only');check(c.status==='accepted'&&o.status==='accepted'&&c.depositBaisa>0,'invalid-transition');check(!c.deposit,'already-paid');
   c.deposit={status:'held',amountBaisa:c.depositBaisa,at:now,test:true};result={id:c.id};break;
 }
 case 'deposit.propose':{
   check(!unresolvedDispute(s,get(s,'contracts',p.id).orderId),'open-dispute');
   const c=get(s,'contracts',p.id),o=get(s,'orders',c.orderId);owner(a,c.providerId);check(['completed','cancelled'].includes(o.status)&&c.deposit?.status==='held','invalid-transition');
   check(!s.tickets.some(t=>t.orderId===o.id&&t.status!=='resolved'),'open-dispute');
   check(c.deposit.proposal?.status!=='pending','deposit-proposal-pending');c.deposit.proposalHistory??=[];if(c.deposit.proposal)c.deposit.proposalHistory.push(structuredClone(c.deposit.proposal));
   const deductionBaisa=integer(p.deductionBaisa,0,c.deposit.amountBaisa);
   c.deposit.proposal={deductionBaisa,refundBaisa:c.deposit.amountBaisa-deductionBaisa,reason:text(p.reason,2000),at:now,status:'pending'};emit(c.customerId,'deposit-proposed',c.id);result={id:c.id};break;
 }
 case 'deposit.decide':{
   check(!unresolvedDispute(s,get(s,'contracts',p.id).orderId),'open-dispute');
   const c=get(s,'contracts',p.id);owner(a,c.customerId);check(s.mode==='demo'&&p.testMode===true,'simulation-only');check(c.deposit?.status==='held'&&c.deposit.proposal?.status==='pending','invalid-transition');
   check(!s.tickets.some(t=>t.orderId===c.orderId&&t.status!=='resolved'),'open-dispute');
   c.deposit.proposal.status=enumOf(p.decision,['accepted','rejected']);c.deposit.proposal.decidedAt=now;
   if(p.decision==='accepted'){c.deposit.status='released_demo';c.deposit.releasedAt=now;}
   emit(c.providerId,'deposit-'+p.decision,c.id);result={id:c.id};break;
 }
 case 'housing.assign':{
   const o=get(s,'orders',p.id);check(!s.contracts.some(c=>c.orderId===o.id&&['proposed','accepted'].includes(c.status)),'contract-lock');owner(a,o.providerId);check(o.kind==='sakani'&&o.status==='accepted','invalid-transition');const r=get(s,'resources',p.resourceId);check(!s.blocks.some(b=>unitsConflict(s.resources,b.resourceId,r.id)&&b.status==='active'&&b.start<o.end&&o.start<b.end),'resource-blocked');
   check(r.ownerId===a.id&&['room','bed'].includes(r.type)&&unitLineage(s.resources,r.id).every(x=>x.status==='available'&&x.expires>o.end)&&r.capacity>=o.quantity,'resource-unavailable');
   check(!s.orders.some(x=>x.id!==o.id&&active(x)&&x.resourceId&&unitsConflict(s.resources,x.resourceId,r.id)&&overlaps(x,o)),'assignment-conflict');o.resourceId=r.id;emit(o.customerId,'housing-assigned',o.id);result={id:o.id};break;
 }
 case 'housing.inventory':{
   const o=get(s,'orders',p.id);check(o.kind==='sakani'&&['accepted','in_progress'].includes(o.status),'invalid-transition');check(a.id===o.customerId||a.id===o.providerId,'not-participant');
   enumOf(p.phase,['arrival','departure']);check(o.status===(p.phase==='arrival'?'accepted':'in_progress'),'invalid-transition');check(!o.inventoryReports?.[p.phase],'structured-inventory-required');check(!o.inventory?.[p.phase]?.[a.id]?.confirmed,'already-confirmed');
   const photoIds=p.photoIds||[];check(Array.isArray(photoIds)&&photoIds.length<=10,'invalid-photos');for(const photoId of photoIds)check(s.documents.some(d=>d.id===photoId&&d.ownerId===a.id&&d.orderId===o.id&&d.purpose==='order'&&['image/png','image/jpeg'].includes(d.mime)&&['approved_demo','approved'].includes(d.status)),'document-not-cleared');
   o.inventory??={};o.inventory[p.phase]??={};o.inventory[p.phase][a.id]={note:text(p.note,2000),confirmed:p.confirmed===true,at:now,photoIds:[...new Set(photoIds)]};result={id:o.id};break;
 }
 case 'order.reschedule':{
   const o=get(s,'orders',p.id);check(!o.acceptBy||o.status!=='requested'||o.acceptBy>now,'acceptance-expired');check(!o.deliveryPlan||o.deliveryPlan.status==='withdrawn','delivery-plan-locked');check(!o.quote||!['pending','accepted'].includes(o.quote.status),'quote-locked');check(o.rentalDeposit?.status!=='held','deposit-held');check(!s.contracts.some(c=>c.orderId===o.id&&['proposed','accepted'].includes(c.status)),'contract-lock');owner(a,o.customerId);check(['requested','accepted'].includes(o.status),'cannot-reschedule');
   check(!s.payments.some(x=>x.orderId===o.id&&x.status==='captured')&&!s.invoices.some(x=>x.orderId===o.id),'paid-order-reschedule-disabled');
   const l=get(s,'listings',o.listingId);check(l.status==='active','listing-unavailable');check(housingReady(s,l,now),'housing-approval-required');providerReady(o.providerId);
   const start=date(p.start),end=date(p.end);available(l,start,end,o.quantity,o.id);check(providerCovers(s,l,start,end),'provider-outside-hours-coverage');if(l.printPricing||l.housingTerms){const amount=calculatePrice(l,{quantity:o.quantity,start,end,details:o.details});check(amount===p.expectedPriceBaisa,'price-changed');o.priceBaisa=amount;o.terms.cancellationFeeBaisa=Math.min(o.terms.cancellationFeeBaisa,amount);}
   if(o.consent){check(p.guardianConsent===true&&s.relationships.some(r=>r.parentId===a.id&&r.childId===o.beneficiaryId&&r.status==='verified'),'guardian-consent-required');o.consentHistory??=[];o.consentHistory.push(structuredClone(o.consent));o.consent=consentSnapshot(a.id,l,start,end,now);}
   o.start=start;o.end=end;o.terms.bufferMinutes=l.bufferMinutes||0;if(o.kind==='sakani'&&o.purpose==='visit')o.acceptBy=new Date(Math.min(Date.parse(start),Date.parse(now)+(l.acceptanceMinutes||1440)*60000)).toISOString();o.status='requested';delete o.driverId;delete o.resourceId;o.history.push({status:'rescheduled',at:now,actorId:a.id});emit(o.providerId,'order-rescheduled',o.id);result={id:o.id};break;
 }
 case 'subscription.create':
 case 'subscription.renew':{
   const prior=command.type==='subscription.renew'?get(s,'subscriptions',p.id):null;if(prior){owner(a,prior.customerId);check(prior.status!=='cancelled','subscription-cancelled');}
   const listingId=prior?.listingId||p.listingId,l=get(s,'listings',listingId);check(l.kind==='darb','transport-required');check(p.expectedUnitPriceBaisa===l.priceBaisa,'price-changed');
   check(Array.isArray(p.periods)&&p.periods.length>0&&p.periods.length<=60,'invalid-periods');
   const normalized=p.periods.map(x=>({start:date(x.start),end:date(x.end)})).sort((x,y)=>x.start.localeCompare(y.start));check(normalized.every((x,i)=>x.end>x.start&&(!i||normalized[i-1].end<=x.start)),'overlapping-occurrences');
   const subId=prior?.id||id('subscription'),orderIds=[];let staged=s;
   for(let i=0;i<p.periods.length;i++){
    const period=p.periods[i];
    if(prior)check(!prior.orderIds.some(oid=>{const o=get(s,'orders',oid);return active(o)&&o.start===date(period.start); }),'duplicate-occurrence');
    const out=execute(staged,a.id,{type:'order.create',key:key+'-sub-'+i,payload:{listingId,start:period.start,end:period.end,quantity:prior?.quantity||p.quantity,beneficiaryId:prior?.beneficiaryId||p.beneficiaryId,guardianConsent:p.guardianConsent===true,pickup:prior?.pickup||p.pickup,destination:prior?.destination||p.destination,pickupPoint:prior?.pickupPoint||p.pickupPoint,destinationPoint:prior?.destinationPoint||p.destinationPoint}},now);
    staged=out.state;get(staged,'orders',out.result.id).subscriptionId=subId;orderIds.push(out.result.id);
   }
   Object.assign(s,staged);
   if(prior){const sub=get(s,'subscriptions',prior.id);sub.orderIds.push(...orderIds);sub.status='active';sub.renewed=now;}
   else {const first=get(s,'orders',orderIds[0]);s.subscriptions.push({id:subId,customerId:a.id,beneficiaryId:first.beneficiaryId,listingId,quantity:first.quantity,pickup:first.pickup,destination:first.destination,pickupPoint:first.pickupPoint,destinationPoint:first.destinationPoint,status:'active',orderIds,created:now});}
   result={id:subId,orderIds};break;
 }
 case 'subscription.pause':
 case 'subscription.cancel':{
   const sub=get(s,'subscriptions',p.id);owner(a,sub.customerId);check(sub.status==='active'||(sub.status==='paused'&&command.type==='subscription.cancel'),'invalid-transition');
   const future=sub.orderIds.map(id=>get(s,'orders',id)).filter(o=>o.start>now&&['requested','accepted'].includes(o.status));
   check(!future.some(o=>s.payments.some(x=>x.orderId===o.id&&x.status==='captured')),'paid-occurrences-present');
   const fees=future.reduce((sum,o)=>sum+(o.status==='accepted'&&Date.parse(o.start)-Date.parse(now)<o.terms.cancellationHours*3600000?o.terms.cancellationFeeBaisa:0),0);
   check(p.acceptFees===true||fees===0,'cancellation-fee-consent-required');
   let staged=s;for(let i=0;i<future.length;i++)staged=execute(staged,a.id,{type:'order.cancel',key:key+'-cancel-'+i,payload:{id:future[i].id,reason:command.type}},now).state;
   Object.assign(s,staged);const updated=get(s,'subscriptions',sub.id);updated.status=command.type==='subscription.pause'?'paused':'cancelled';updated.updated=now;
   result={id:sub.id,cancelled:future.length,feeBaisa:fees};break;
 }
 case 'settlement.prepare':{
   admin(a);providerReady(p.providerId);const rate=integer(p.commissionBps,0,10000);check(p.testMode===true&&s.mode==='demo','simulation-only');
   const already=new Set(s.settlements.filter(x=>x.status!=='void').flatMap(x=>x.lines.map(l=>l.orderId)));
   const eligible=s.orders.filter(o=>o.providerId===p.providerId&&o.status==='completed'&&!already.has(o.id)&&!s.tickets.some(t=>t.orderId===o.id&&t.status!=='resolved')&&!s.refunds.some(r=>r.orderId===o.id&&r.status!=='completed'));
   const lines=eligible.flatMap(o=>{const pay=s.payments.find(x=>x.orderId===o.id&&x.status==='captured');if(!pay)return [];const refunds=s.refunds.filter(x=>x.orderId===o.id&&x.status==='completed').reduce((n,x)=>n+x.amountBaisa,0),gross=pay.amountBaisa-refunds;check(gross>=0,'negative-balance');const commission=Math.round(gross*rate/10000);return [{orderId:o.id,paymentId:pay.id,grossBaisa:gross,commissionBaisa:commission,netBaisa:gross-commission}];});
   check(lines.length>0,'no-settleable-orders');const record={id:id('settlement'),providerId:p.providerId,commissionBps:rate,agreement:text(p.agreement,200),lines,status:'draft',preparedBy:a.id,created:now,test:true,totalBaisa:lines.reduce((n,x)=>n+x.netBaisa,0)};s.settlements.push(record);result={id:record.id};break;
 }
 case 'settlement.approve':{
   admin(a);const record=get(s,'settlements',p.id);check(s.mode==='demo'&&p.testMode===true,'simulation-only');check(record.status==='draft','invalid-transition');check(record.preparedBy!==a.id,'independent-review-required');
   check(!record.lines.some(l=>s.tickets.some(t=>t.orderId===l.orderId&&t.status!=='resolved')||s.refunds.some(r=>r.orderId===l.orderId&&r.status!=='completed')||((s.payments.find(p=>p.id===l.paymentId)?.amountBaisa||0)-s.refunds.filter(r=>r.orderId===l.orderId&&r.status==='completed').reduce((n,r)=>n+r.amountBaisa,0)!==l.grossBaisa)),'settlement-needs-reconciliation');record.status='approved';record.approvedBy=a.id;record.approvedAt=now;result={id:record.id};break;
 }
 case 'settlement.simulate':{
   admin(a);const record=get(s,'settlements',p.id);check(s.mode==='demo'&&p.testMode===true,'simulation-only');check(record.status==='approved','invalid-transition');check(!record.lines.some(l=>s.tickets.some(t=>t.orderId===l.orderId&&t.status!=='resolved')||s.refunds.some(r=>r.orderId===l.orderId&&r.status!=='completed')||((s.payments.find(p=>p.id===l.paymentId)?.amountBaisa||0)-s.refunds.filter(r=>r.orderId===l.orderId&&r.status==='completed').reduce((n,r)=>n+r.amountBaisa,0)!==l.grossBaisa)),'settlement-needs-reconciliation');record.status='paid';record.paidAt=now;record.reference=text(p.reference,100);result={id:record.id};break;
 }
 case 'settlement.void':{admin(a);const record=get(s,'settlements',p.id);check(record.status==='draft'||record.status==='approved','invalid-transition');record.status='void';record.reason=text(p.reason,500);result={id:record.id};break;}
 case 'document.register':{
   const record={id:id('document'),ownerId:a.id,name:text(p.name,120),size:integer(p.size,1,5242880),mime:enumOf(p.mime,['application/pdf','image/png','image/jpeg']),sha256:text(p.sha256,64),purpose:enumOf(p.purpose,['provider','order','guardian','printing']),blobKey:p.blobKey?text(p.blobKey,100):null,status:'quarantined',created:now};
   check(/^[a-f0-9]{64}$/.test(record.sha256),'invalid-digest');
   check(s.documents.filter(d=>d.ownerId===a.id&&d.status!=='deleted').reduce((n,d)=>n+d.size,0)+record.size<=20971520,'document-quota');
   if(record.purpose==='order'){const o=get(s,'orders',p.orderId);orderParticipant(o);record.orderId=o.id;}
   s.documents.push(record);result={id:record.id};break;
 }
 case 'document.review':{
   admin(a);check(s.mode==='demo'&&p.testMode===true,'simulation-only');const d=get(s,'documents',p.id);check(d.status==='quarantined','invalid-transition');if(p.decision==='approved_demo')check(!contentBlocked(s,'document',d.id),'content-restricted');d.status=enumOf(p.decision,['approved_demo','rejected']);d.reason=text(p.reason,500);d.reviewer=a.id;d.reviewed=now;result={id:d.id};break;
 }
 case 'document.delete':{
   const d=get(s,'documents',p.id);owner(a,d.ownerId);check(d.status!=='deleted','invalid-transition');check(!s.orders.some(o=>o.quote?.status==='pending'&&o.quote.expires>now&&o.quote.attachmentIds?.includes(d.id)),'document-in-use');check(!s.disputes.some(r=>r.status!=='settled'&&r.evidence.some(e=>e.ids.includes(d.id))),'document-in-use');check(!s.orders.some(o=>o.details?.documentId===d.id&&['requested','accepted','in_progress'].includes(o.status)),'document-in-use');check(!s.orders.some(o=>['accepted','in_progress'].includes(o.status)&&Object.values(o.inventoryReports||{}).some(r=>r.items.some(i=>i.photoIds.includes(d.id)))),'document-in-use');check(!s.contentCases.some(r=>r.targetType==='document'&&r.targetId===d.id&&['pending','restricted','appealed'].includes(r.status)),'content-evidence-held');d.status='deleted';d.deletedAt=now;result={id:d.id};break;
 }
 case 'order.repeat':{
   const source=get(s,'orders',p.id);owner(a,source.customerId);check(source.kind==='darb','transport-required');
   check(Array.isArray(p.periods)&&p.periods.length>0&&p.periods.length<=31,'invalid-periods');
   // Execute the same booking policy for each occurrence; failure rolls back the whole batch.
   let staged=s;const ids=[];
   for(let i=0;i<p.periods.length;i++){
    const period=p.periods[i];const out=execute(staged,a.id,{key:key+'-occurrence-'+i,type:'order.create',payload:{listingId:source.listingId,beneficiaryId:source.beneficiaryId,guardianConsent:p.guardianConsent===true,start:period.start,end:period.end,quantity:source.quantity,pickup:source.pickup,destination:source.destination,pickupPoint:source.pickupPoint,destinationPoint:source.destinationPoint}},now);
    staged=out.state;ids.push(out.result.id);
   }
   Object.assign(s,staged);result={id:source.id,orderIds:ids};break;
 }
 case 'order.transition':{
   const o=get(s,'orders',p.id);owner(a,o.providerId);providerReady(o.providerId);
   check(!['pending','disputed'].includes(o.absence?.status),'absence-review-required');
   const next=enumOf(p.status,['accepted','rejected','in_progress','completed']);
   const transitions={requested:['accepted','rejected'],accepted:['in_progress'],in_progress:['completed']};check(transitions[o.status]?.includes(next),'invalid-transition');
   if(['accepted','in_progress'].includes(next)){check(housingReady(s,get(s,'listings',o.listingId),now),'housing-approval-required');check(!contentBlocked(s,'listing',o.listingId),'content-restricted');if(o.details?.documentId)check(!contentBlocked(s,'document',o.details.documentId),'content-restricted');}
   if(['accepted','in_progress'].includes(next)&&o.consent)check(consentValid(s,o,now),'guardian-consent-required');
   if(next==='accepted'&&o.acceptBy)check(now<o.acceptBy,'acceptance-expired');
   if(['accepted','in_progress'].includes(next)&&o.serviceCode==='A02')check(s.documents.some(d=>d.id===o.details?.documentId&&d.ownerId===o.customerId&&d.purpose==='printing'&&['approved_demo','approved'].includes(d.status)),'document-not-cleared');
   if(next==='in_progress'){check(!o.substitution||o.substitution.status!=='pending'||o.substitution.expires<=now,'substitution-pending');check(!o.quote||o.quote.status!=='pending'||o.quote.expires<=now,'quote-pending');check(o.start<=now&&now<o.end,'outside-order-period');check(o.priceBaisa===0||s.payments.some(x=>x.orderId===o.id&&x.status==='captured'),'payment-required');if(o.kind==='darb'){check(o.driverId&&o.resourceId,'assignment-required');providerReady(o.driverId);check(!s.orders.some(x=>x.id!==o.id&&x.driverId===o.driverId&&x.status==='in_progress'),'driver-already-driving');const r=get(s,'resources',o.resourceId);check(r.status==='available'&&r.expires>now,'resource-unavailable');}}
   if(next==='in_progress'&&o.kind==='sakani'&&o.purpose!=='visit'){const c=s.contracts.find(c=>c.orderId===o.id&&['proposed','accepted'].includes(c.status));if(c){check(c.status==='accepted','contract-acceptance-required');check(c.depositBaisa===0||c.deposit?.status==='held','deposit-required');}check(o.resourceId,'assignment-required');check(inventoryConfirmed(o,'arrival'),'inventory-confirmation-required');}
   if(next==='completed'&&o.kind==='sakani'&&o.purpose!=='visit')check(inventoryConfirmed(o,'departure'),'inventory-confirmation-required');
   if(next==='in_progress'&&o.requiresDelivery)check(o.deliveryPlan?.status==='accepted','delivery-plan-required');
   if(next==='in_progress'&&o.rentalDepositBaisa>0)check(o.rentalDeposit?.status==='held','deposit-required');
   if(next==='in_progress'&&o.requiresAsset)check(o.resourceId,'assignment-required');
   if(next==='completed'&&(o.requiresDelivery||o.requiresAsset))check(['pickup','return'].every(phase=>s.deliverySteps.some(d=>d.orderId===o.id&&d.phase===phase&&d.confirmations[o.customerId]&&d.confirmations[o.providerId])),'return-confirmation-required');
   if(next==='completed'&&o.kind==='darb'){check(!s.tickets.some(t=>t.orderId===o.id&&t.kind==='safety'&&t.status!=='resolved'),'open-safety-incident');check(o.riders.every(r=>r.absent||r.boarded&&r.delivered),'passengers-not-delivered');check(p.vehicleChecked===true,'vehicle-check-required');o.vehicleChecked={by:a.id,at:now};}
   o.status=next;o.history.push({status:next,at:now,actorId:a.id});emit(o.customerId,'order-'+next,o.id);result={id:o.id};break;
 }
 case 'order.cancel':{
   check(!['pending','disputed'].includes(get(s,'orders',p.id).absence?.status),'absence-review-required');
   const o=get(s,'orders',p.id);check(a.id===o.customerId||a.id===o.providerId,'not-participant');check(['requested','accepted'].includes(o.status),'cannot-cancel');
   const fee=a.id===o.customerId&&o.status==='accepted'&&Date.parse(o.start)-Date.parse(now)<o.terms.cancellationHours*3600000?o.terms.cancellationFeeBaisa:0;
   for(const j of s.deliveryJobs.filter(j=>j.orderId===o.id&&j.status==='planned')){j.status='cancelled';delete j.code;}o.status='cancelled';o.reason=text(p.reason,500);o.cancellationFeeBaisa=fee;o.history.push({status:'cancelled',at:now,actorId:a.id});
   const paid=s.payments.find(x=>x.orderId===o.id&&x.status==='captured');if(paid&&paid.amountBaisa>fee)s.refunds.push({id:id('refund'),orderId:o.id,paymentId:paid.id,amountBaisa:paid.amountBaisa-fee,status:'requested',created:now});
   emit(o.customerId===a.id?o.providerId:o.customerId,'order-cancelled',o.id);result={id:o.id,feeBaisa:fee};break;
 }
 case 'trip.assign':{
   const o=get(s,'orders',p.id);owner(a,o.providerId);check(o.kind==='darb'&&o.status==='accepted','invalid-transition');
   const r=get(s,'resources',p.resourceId);check(!s.blocks.some(b=>unitsConflict(s.resources,b.resourceId,r.id)&&b.status==='active'&&b.start<o.end&&o.start<b.end),'resource-blocked');check(r.ownerId===a.id&&r.type==='vehicle'&&r.status==='available'&&r.expires>o.end&&r.capacity>=o.quantity,'resource-unavailable');
   const driver=get(s,'users',p.driverId);check(!busyDelivery(s,driver.id,o.start,o.end)&&!tripBusy(s,driver.id,o.start,o.end,now,o.id),'assignment-conflict');check(driver.role==='driver','driver-required');check(!driver.disabled&&driver.available!==false,'driver-unavailable');providerReady(driver.id);check(providerCovers(s,{...get(s,'listings',o.listingId),providerId:driver.id},o.start,o.end),'provider-outside-hours-coverage');
   check(!s.orders.some(x=>x.id!==o.id&&active(x)&&overlaps(x,o)&&(x.resourceId===r.id||x.driverId===driver.id)),'assignment-conflict');
   if(o.driverId&&o.driverId!==driver.id){check(typeof p.reason==='string'&&p.reason.trim().length>0,'replacement-reason-required');o.assignments??=[];o.assignments.push({driverId:o.driverId,resourceId:o.resourceId,at:now,reason:text(p.reason,500)});}o.resourceId=r.id;o.driverId=driver.id;emit(driver.id,'trip-assigned',o.id);emit(o.customerId,'trip-assigned',o.id);result={id:o.id};break;
 }
 case 'trip.passenger':{
   const o=get(s,'orders',p.id);check(o.driverId===a.id&&o.status==='in_progress','driver-required');
   const rider=o.riders.find(r=>r.id===p.riderId)||fail('not-found');enumOf(p.action,['board','deliver']);
   check(p.confirmation===true,'confirmation-required');check(!rider.absent,'rider-absent');
   const beneficiary=get(s,'users',o.beneficiaryId);
   if(!beneficiary.adult)check(s.relationships.some(r=>r.parentId===o.customerId&&r.childId===o.beneficiaryId&&r.status==='verified'),'guardian-required');
   if(!beneficiary.adult||s.handoffs.some(h=>h.orderId===o.id&&h.riderId===rider.id&&h.phase===p.action)){
    const h=s.handoffs.find(h=>h.orderId===o.id&&h.riderId===rider.id&&h.phase===p.action&&h.status==='active');
    check(h&&h.expires>now&&h.attempts<5,'handoff-required');
    if(p.token!==h.token){h.attempts++;if(h.attempts>=5){h.status='locked';delete h.token;}result={id:o.id,verified:false};break;}
    h.status='used';delete h.token;
   }
   if(!beneficiary.adult&&p.action==='deliver'){check(s.relationships.some(r=>r.parentId===o.customerId&&r.childId===o.beneficiaryId&&r.status==='verified'),'guardian-required');check(p.guardianId===o.customerId||s.delegates.some(d=>d.parentId===o.customerId&&d.childId===o.beneficiaryId&&d.userId===p.guardianId&&d.status==='active'&&d.expires>now),'guardian-required');}
   if(p.action==='board'){if(o.consent)check(consentValid(s,o,now),'guardian-consent-required');check(!rider.boarded,'already-boarded');rider.boarded=true;rider.boardedAt=now;}
   else {check(rider.boarded&&!rider.delivered,'invalid-transition');const b=get(s,'users',o.beneficiaryId);rider.delivered=true;rider.deliveredAt=now;}
   emit(o.customerId,'passenger-'+p.action,o.id);result={id:o.id};break;
 }
 case 'trip.location':{
   const o=get(s,'orders',p.id);check(o.driverId===a.id&&o.status==='in_progress','driver-required');
   check(Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lng)&&Math.abs(p.lng)<=180,'invalid-coordinates');
   const sampled=date(p.sampled);check(sampled<=now&&Date.parse(now)-Date.parse(sampled)<=60000,'stale-location');check(!o.location||sampled>o.location.sampled,'out-of-order-location');
   if(p.speedMps!==undefined)check(Number.isFinite(p.speedMps)&&p.speedMps>=0&&p.speedMps<=100,'invalid-speed');if(p.speedMps>1)o.driverSafety={driverId:a.id,state:'driving',at:now,source:'location-speed'};o.location={lat:p.lat,lng:p.lng,sampled,...(p.speedMps!==undefined?{speedMps:p.speedMps}:{})};result={id:o.id};break;
 }
 case 'payment.prepare':
 case 'payment.simulate':{
   const prepared=command.type==='payment.prepare';if(prepared){check(s.mode!=='demo'&&p.source==='server','server-payment-required');check([p.reference,p.provider,p.merchant].every(v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,100}$/.test(v)),'invalid-payment-intent');}else check(p.testMode===true&&s.mode==='demo','simulation-only');const o=get(s,'orders',p.id);owner(a,o.customerId);if(prepared){providerReady(o.providerId);check(o.end>now,'outside-order-period');}if(o.consent)check(consentValid(s,o,now),'guardian-consent-required');check(!['pending','disputed'].includes(o.absence?.status),'absence-review-required');check(o.status==='accepted','invalid-transition');
   check(!s.payments.some(x=>x.orderId===o.id&&x.status==='pending_verification'),'payment-verification-required');check(!s.payments.some(x=>x.orderId===o.id&&x.status==='captured'),'already-paid');check(!o.substitution||o.substitution.status!=='pending'||o.substitution.expires<=now,'substitution-pending');check(!o.quote||o.quote.status!=='pending'||o.quote.expires<=now,'quote-pending');
   check(!contentBlocked(s,'listing',o.listingId)&&(!o.details?.documentId||!contentBlocked(s,'document',o.details.documentId)),'content-restricted');
   if(p.pricingConsent!==undefined){check(p.pricingConsent===checkoutFingerprint(o),'checkout-changed');o.checkoutConsent={fingerprint:p.pricingConsent,by:a.id,at:now,source:'payment-confirmation'};}check(o.checkoutConsent?.fingerprint===checkoutFingerprint(o),'checkout-required');
   const payment={id:id('payment'),orderId:o.id,amountBaisa:o.priceBaisa,status:prepared||p.pending===true?'pending_verification':p.success===true?'captured':'failed',currency:'OMR',test:prepared?p.test!==false:true,at:now,...(prepared?{reference:p.reference,provider:p.provider,merchant:p.merchant}:{} )};s.payments.push(payment);emit(o.customerId,'payment-'+payment.status,o.id);result={id:payment.id};break;
 }
 case 'refund.simulate':{
   admin(a);check(s.mode==='demo'&&p.testMode===true,'simulation-only');const refund=get(s,'refunds',p.id);check(refund.status==='requested','invalid-transition');refund.status='completed';refund.test=true;refund.at=now;result={id:refund.id};break;
 }
 case 'review.create':{
   const o=get(s,'orders',p.id);owner(a,o.customerId);check(o.status==='completed','completed-order-required');check(!s.reviews.some(x=>x.orderId===o.id),'already-reviewed');
   const review={id:id('review'),orderId:o.id,authorId:a.id,providerId:o.providerId,driverId:o.driverId||null,driverRating:o.driverId&&p.driverRating!==undefined?integer(p.driverRating,1,5):null,rating:integer(p.rating,1,5),text:text(p.text,1000),status:'visible',created:now};s.reviews.push(review);result={id:review.id};break;
 }
 case 'review.moderate':{
   admin(a);const r=get(s,'reviews',p.id);r.status=enumOf(p.status,['visible','hidden']);r.reason=text(p.reason,500);r.reviewer=a.id;result={id:r.id};break;
 }
 case 'ticket.create':{
   const o=get(s,'orders',p.orderId);orderParticipant(o);const t={id:id('ticket'),orderId:o.id,authorId:a.id,kind:enumOf(p.kind,['complaint','maintenance','safety','lost_item']),priority:enumOf(p.priority,['normal','urgent']),text:text(p.text,2000),status:'open',created:now,replies:[]};if(o.kind==='sakani'&&['maintenance','safety'].includes(t.kind))t.sla=ticketSla(s,o,now,t.priority);s.tickets.push(t);emit(o.providerId,'ticket-open',t.id);result={id:t.id};break;
 }
 case 'ticket.update':{
   const t=get(s,'tickets',p.id),o=get(s,'orders',t.orderId);check(a.role==='admin'||a.id===o.providerId,'operator-required');
   if(p.status==='resolved'&&t.serviceOrderIds?.length)check(t.serviceOrderIds.every(id=>['completed','cancelled','rejected'].includes(get(s,'orders',id).status)),'maintenance-service-active');if(t.kind==='safety'&&p.status==='resolved')admin(a);const status=enumOf(p.status,['open','in_progress','resolved']);check(t.status!==status||status!=='resolved','invalid-transition');if(t.sla){if(t.status==='resolved'&&status!=='resolved'){t.slaHistory??=[];t.slaHistory.push(structuredClone(t.sla));t.sla=ticketSla(s,o,now,t.priority);}else if(!t.sla.respondedAt){t.sla.respondedAt=now;t.sla.responseBreached=now>t.sla.responseBy;}if(status==='resolved'){t.sla.resolvedAt=now;t.sla.resolutionBreached=now>t.sla.resolveBy;}}t.status=status;t.replies.push({by:a.id,text:text(p.text,2000),at:now});emit(t.authorId,'ticket-'+status,t.id);result={id:t.id};break;
 }
 case 'message.send':{
   const o=get(s,'orders',p.orderId);orderParticipant(o);check(['requested','accepted','in_progress'].includes(o.status),'conversation-closed');
   const u=get(s,'users',a.id);check(u.adult===true,'guardian-messaging-required');
   check(!s.messageBlocks.some(b=>b.active&&[o.customerId,o.providerId].includes(b.by)&&[o.customerId,o.providerId].includes(b.targetId)),'conversation-blocked');
   const m={id:id('message'),orderId:o.id,senderId:a.id,text:text(p.text,1000),at:now};s.messages.push(m);for(const uid of [o.customerId,o.providerId])if(uid!==a.id)emit(uid,'message',o.id);result={id:m.id};break;
 }
 case 'notification.read':{const n=get(s,'notifications',p.id);owner(a,n.userId);n.read=true;result={id:n.id};break;}
 case 'consent.save':{
   const record={id:a.id,analytics:p.analytics===true,marketing:a.adult===true&&p.marketing===true,whatsapp:a.adult===true&&p.marketing===true&&p.whatsapp===true,at:now,version:'1'};
   const old=s.consents.find(x=>x.id===a.id);if(old)Object.assign(old,record);else s.consents.push(record);result={id:a.id};break;
 }
 case 'ad.save':{
   admin(a);const old=p.id?get(s,'ads',p.id):null;
   const record={id:old?.id||id('ad'),title:text(p.title,120),path:enumOf(p.path,['aoun','darb','sakani']),start:date(p.start),end:date(p.end),status:enumOf(p.status,['draft','active','paused']),url:text(p.url,300)};
   check(record.end>record.start,'invalid-period');let url;try{url=new URL(record.url);}catch{fail('invalid-url');}check(url.protocol==='https:'&&!url.username&&!url.password,'invalid-url');
   if(old)Object.assign(old,record);else s.ads.push(record);result={id:record.id};break;
 }
 case 'account.disable':{check(!s.deliveryJobs.some(j=>j.courierId===a.id&&j.status==='planned'&&s.orders.some(o=>o.id===j.orderId&&['accepted','in_progress'].includes(o.status))),'active-delivery-jobs');check(!externalObligations(s,a.id),'external-obligations');check(!hasRentalHold(s,a.id),'deposit-held');
   check(!s.contracts.some(c=>(c.customerId===a.id||c.providerId===a.id)&&c.deposit?.status==='held'),'deposit-held');
   check(a.role!=='admin','admin-transfer-required');check(!s.orders.some(o=>participants(o).includes(a.id)&&active(o)&&o.status!=='completed'),'active-orders-exist');
   a.disabled=true;for(const h of s.seatHolds.filter(h=>h.customerId===a.id&&h.status==='held'))h.status='released';const c=s.consents.find(x=>x.id===a.id);if(c){c.analytics=false;c.marketing=false;c.whatsapp=false;}
   const pr=s.providers.find(x=>x.id===a.id);if(pr)pr.status='suspended';for(const l of s.listings.filter(x=>x.providerId===a.id))l.status='paused';result={id:a.id};break;
 }
 default:result=operations({s,a,p,now,id,check,text,integer,date,enumOf,get,owner,admin,providerReady,emit,execute,key,type:command.type});if(!result)fail('unknown-command');
 }
 initializeOperations(s);postJournal(s,now);
 s.revision++;s.audit.push({id:id('audit'),revision:s.revision,actorId:a.id,action:command.type,entityId:result?.id,at:now});
 s.idempotency.push({actorId:a.id,key,fingerprint,result:structuredClone(result)});
 return {state:s,result,replayed:false};
}
export function view(s,actorId,clock=new Date().toISOString(),{sharedSnapshot=false}={}){
 // Clone only orders the read projection may change. The final response is still
 // deeply detached, so neither the caller nor expiry/hydration can alter storage.
 const nowForView=date(clock);
 if(sharedSnapshot){
  const legacyIds=new Set((s.invoices||[]).map(i=>i.orderId));
  s={...s,orders:s.orders.map(o=>(o.status==='requested'&&o.acceptBy&&o.acceptBy<=nowForView||legacyIds.has(o.id)&&!o.pricingSnapshot?.disclosure)?structuredClone(o):o)};
 }else s=structuredClone(s);
 initializeOperations(s);for(const o of s.orders)if(o.status==='requested'&&o.acceptBy&&o.acceptBy<=nowForView){o.status='rejected';o.expired=true;o.reason='انتهت مهلة قبول المعاينة';}
 const a=get(s,'users',actorId);check(!a.disabled,'account-disabled');const now=date(clock),isAdmin=a.role==='admin';
 const orders=s.orders.filter(o=>isAdmin||participants(o).includes(a.id));const ids=new Set(orders.map(o=>o.id));
 const listings=s.listings.filter(l=>isAdmin||l.providerId===a.id||(l.status==='active'&&!contentBlocked(s,'listing',l.id)&&publicationReady(l)&&providerScope(s,l)&&housingReady(s,l,now)&&l.windows.some(w=>w.end>now)&&s.providers.some(p=>p.id===l.providerId&&p.status==='approved'&&providerApproved(s,p,now)&&p.documents.every(d=>d.expires>now))));
 const paid=s.payments.filter(x=>x.status==='captured'&&ids.has(x.orderId));
 return structuredClone({...operationView(s,a,now),providerProfiles:(s.providerProfiles||[]).filter(r=>isAdmin||r.providerId===a.id),housingDossiers:(s.housingDossiers||[]).filter(d=>isAdmin||d.ownerId===a.id),seatHolds:(s.seatHolds||[]).filter(h=>h.customerId===a.id).map(h=>({...h,status:h.status==='held'&&!activeHold(h,now)?'expired':h.status})),contracts:(s.contracts||[]).filter(c=>isAdmin||c.customerId===a.id||c.providerId===a.id),subscriptions:(s.subscriptions||[]).filter(x=>isAdmin||x.customerId===a.id||s.orders.some(o=>x.orderIds.includes(o.id)&&o.providerId===a.id)),settlements:(s.settlements||[]).filter(x=>isAdmin||x.providerId===a.id),documents:(s.documents||[]).filter(x=>isAdmin||x.ownerId===a.id||canReadDocument(s,a.id,x.id)),supportAssignees:(isAdmin||s.providers.some(p=>p.id===a.id))?s.users.filter(u=>!u.disabled&&u.role==='admin').map(u=>({id:u.id,name:u.name})):[],supportPolicies:(s.supportPolicies||[]).filter(x=>isAdmin||x.providerId===a.id),reconciliations:isAdmin?(s.reconciliations||[]):[],revision:s.revision,me:a,listings:listings.map(l=>({...l,housingOverview:housingPublic(s,l,now),inspection:(s.inspections||[]).filter(i=>i.listingId===l.id&&i.listingVersion===l.version&&i.status==='active'&&i.expires>now).map(i=>({inspector:i.inspector,authority:i.authority,inspectedAt:i.inspectedAt,expires:i.expires,test:true}))[0]})),inspections:(s.inspections||[]).filter(i=>isAdmin||s.listings.some(l=>l.id===i.listingId&&l.providerId===a.id)),disputes:(s.disputes||[]).filter(d=>isAdmin||[d.customerId,d.providerId].includes(a.id)),orders:orders.map(o=>({...o,location:o.status==='in_progress'&&o.location&&Date.parse(now)-Date.parse(o.location.sampled)<=60000?o.location:undefined,trackingStale:o.status==='in_progress'&&(!o.location||Date.parse(now)-Date.parse(o.location.sampled)>60000)})),providers:s.providers.filter(p=>isAdmin||p.id===a.id),resources:s.resources.filter(r=>isAdmin||r.ownerId===a.id),relationships:s.relationships.filter(r=>isAdmin||r.parentId===a.id||r.childId===a.id),reviews:s.reviews.filter(r=>r.status==='visible'||isAdmin||r.authorId===a.id),tickets:s.tickets.filter(t=>isAdmin||t.authorId===a.id||s.orders.some(o=>o.id===t.orderId&&o.providerId===a.id)).map(t=>({...t,overdue:ticketDeadline(t,now)})),messages:s.messages.filter(m=>ids.has(m.orderId)),notifications:s.notifications.filter(n=>n.userId===a.id),payments:s.payments.filter(p=>ids.has(p.orderId)),refunds:s.refunds.filter(p=>ids.has(p.orderId)),consent:s.consents.find(c=>c.id===a.id),ads:s.ads.filter(x=>isAdmin||(a.adult&&s.consents.some(c=>c.id===a.id&&c.marketing)&&x.status==='active'&&x.start<=now&&x.end>now)),audit:isAdmin?s.audit:s.audit.filter(e=>e.actorId===a.id),stats:{orders:orders.length,completed:orders.filter(o=>o.status==='completed').length,pending:orders.filter(o=>o.status==='requested').length,capturedBaisa:paid.reduce((n,p)=>n+p.amountBaisa,0),refundedBaisa:s.refunds.filter(r=>ids.has(r.orderId)&&r.status==='completed').reduce((n,p)=>n+p.amountBaisa,0)}});
}
export function searchListings(s,query,kind,clock){return discover(s,{query,kind},clock).listings;}
export function receipt(s,actorId,orderId){const v=view(s,actorId),o=v.orders.find(o=>o.id===orderId)||fail('not-found');const paid=v.payments.find(p=>p.orderId===o.id&&p.status==='captured')||fail('payment-required');return {number:paid.id,currency:'OMR',title:o.title,quantity:o.quantity,totalBaisa:paid.amountBaisa,test:paid.test===true,paidAt:paid.at,notice:'إيصال محاكاة - ليس فاتورة ضريبية ولا إثبات دفع فعلي'};}
