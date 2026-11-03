export const amenityKeys=['water','electricity','internet','kitchen','laundry','parking','accessible'];
const clear=(s,id,owner)=>s.documents.some(d=>d.id===id&&d.ownerId===owner&&d.purpose==='provider'&&['approved_demo','approved'].includes(d.status)&&!(s.contentCases||[]).some(c=>c.targetType==='document'&&c.targetId===id&&['restricted','appealed'].includes(c.status)));
export function housingReady(s,l,now){if(l.kind!=='sakani'||l.sampleOnly===true)return true;const d=(s.housingDossiers||[]).find(d=>d.listingId===l.id&&d.listingVersion===l.version&&d.status==='approved'&&d.expires>now);return Boolean(d&&clear(s,d.rightDocumentId,l.providerId)&&d.photoIds.every(id=>clear(s,id,l.providerId)));}
export function housingPublic(s,l,now){const d=(s.housingDossiers||[]).find(d=>d.listingId===l.id&&d.listingVersion===l.version&&d.status==='approved'&&d.expires>now);return d&&housingReady(s,l,now)?{amenities:d.amenities,photoIds:d.photoIds,description:d.description,reviewedLocally:true}:null;}
export function housingApproval(c){const {s,a,p,now,id,check,get,owner,admin,text,date,emit}=c;
 switch(c.type){
 case 'housing.submit':{
  const l=get(s,'listings',p.listingId);owner(a,l.providerId);check(l.kind==='sakani','housing-required');check(!s.orders.some(o=>o.listingId===l.id&&!['completed','rejected','cancelled'].includes(o.status)),'listing-has-active-orders');
  check(clear(s,p.rightDocumentId,a.id),'housing-right-required');const expires=date(p.expires);check(expires>now,'documents-expired');
  check(Array.isArray(p.photoIds)&&p.photoIds.length>=1&&p.photoIds.length<=12&&new Set(p.photoIds).size===p.photoIds.length,'housing-photos-required');
  for(const photoId of p.photoIds)check(photoId!==p.rightDocumentId&&clear(s,photoId,a.id)&&s.documents.find(d=>d.id===photoId).mime.startsWith('image/'),'housing-photos-required');
  check(p.photoConsent===true,'housing-photo-consent');check(p.amenities&&amenityKeys.every(k=>['included','extra','unavailable'].includes(p.amenities[k])),'housing-amenities-required');
  for(const d of s.housingDossiers.filter(d=>d.listingId===l.id&&['pending','approved'].includes(d.status)))d.status='superseded';
  l.version++;l.status='pending';l.sampleOnly=false;
  const d={id:id('housing-dossier'),listingId:l.id,listingVersion:l.version,ownerId:a.id,rightDocumentId:p.rightDocumentId,rightBasis:c.enumOf(p.rightBasis,['owner','authorized-agent','sublease']),rightReference:text(p.rightReference,200),expires,photoIds:[...p.photoIds],photoConsent:true,amenities:Object.fromEntries(amenityKeys.map(k=>[k,p.amenities[k]])),description:text(p.description,1000),status:'pending',created:now};
  s.housingDossiers.push(d);emit(a.id,'housing-review-required',d.id);return {id:d.id};
 }
 case 'housing.review':{
  admin(a);const d=get(s,'housingDossiers',p.id),l=get(s,'listings',d.listingId);check(d.ownerId!==a.id,'self-approval');check(d.status==='pending'&&d.listingVersion===l.version,'housing-review-stale');const decision=c.enumOf(p.decision,['approved','rejected']);
  if(decision==='approved'){check(d.expires>now&&clear(s,d.rightDocumentId,d.ownerId)&&d.photoIds.every(x=>clear(s,x,d.ownerId)),'housing-evidence-unavailable');check(p.rightChecked===true&&p.photosChecked===true&&p.amenitiesChecked===true,'housing-checklist-required');}
  Object.assign(d,{status:decision,reviewerId:a.id,reviewedAt:now,reason:text(p.reason,1000)});emit(d.ownerId,'housing-'+decision,d.id);return {id:d.id};
 }
 case 'housing.revoke':{
  admin(a);const d=get(s,'housingDossiers',p.id);check(d.status==='approved','invalid-transition');d.status='revoked';d.reason=text(p.reason,1000);d.revokedAt=now;d.revokedBy=a.id;const l=get(s,'listings',d.listingId);l.status='paused';for(const o of s.orders.filter(o=>o.listingId===l.id&&!['completed','cancelled','rejected'].includes(o.status)))emit(o.customerId,'housing-approval-revoked',o.id);emit(d.ownerId,'housing-approval-revoked',d.id);return {id:d.id};
 }
 default:return null;
 }}
