import {housingReady} from './housing-approval.mjs';
// Demo authorization; the production API must enforce this with its trusted session.
export function canReadDocument(state,actorId,documentId){
 const actor=state.users.find(u=>u.id===actorId&&!u.disabled);
 const d=(state.documents||[]).find(d=>d.id===documentId);
 if(!actor||!d||!['approved_demo','approved'].includes(d.status)||(state.contentCases||[]).some(r=>r.targetType==='document'&&r.targetId===d.id&&['restricted','appealed'].includes(r.status)))return false;
 if(d.ownerId===actorId)return true;
 if(actor.role==='admin'&&(state.providerProfiles||[]).some(r=>[r.licenseId,r.bankEvidenceId].includes(d.id)))return true;
 if((state.housingDossiers||[]).some(r=>(actor.role==='admin'&&[r.rightDocumentId,...r.photoIds].includes(d.id))||(r.photoIds.includes(d.id)&&r.status==='approved'&&r.expires>new Date().toISOString()&&state.listings.some(l=>l.id===r.listingId&&l.status==='active'&&l.version===r.listingVersion&&housingReady(state,l,new Date().toISOString())))))return true;
 if(d.purpose==='order'&&state.orders.some(o=>o.id===d.orderId&&[o.customerId,o.providerId].includes(actorId)&&[o.quote,...(o.quoteHistory||[])].some(q=>q?.attachmentIds?.includes(d.id))))return true;
 if(d.purpose==='order'&&(state.disputes||[]).some(r=>r.orderId===d.orderId&&[r.customerId,r.providerId,r.reviewerId].includes(actorId)&&r.evidence.some(e=>e.ids.includes(d.id))))return true;
 if(d.purpose==='order'&&state.orders.some(o=>o.id===d.orderId&&[o.customerId,o.providerId].includes(actorId)&&!['cancelled','rejected'].includes(o.status)&&Object.values(o.inventoryReports||{}).some(r=>r.items.some(i=>i.photoIds.includes(d.id)))))return true;
 if(d.purpose!=='printing')return false;
 return state.orders.some(o=>o.serviceCode==='A02'&&o.details?.documentId===d.id&&o.customerId===d.ownerId&&o.providerId===actorId&&['accepted','in_progress'].includes(o.status));
}
export function documentForRead(state,actorId,documentId){
 if(!canReadDocument(state,actorId,documentId))throw Error('document-access-denied');
 return state.documents.find(d=>d.id===documentId);
}
