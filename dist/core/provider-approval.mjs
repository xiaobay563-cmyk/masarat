import {serviceCatalog} from './service-catalog.mjs';
const cleared=(s,id,owner)=>s.documents.some(d=>d.id===id&&d.ownerId===owner&&d.purpose==='provider'&&['approved_demo','approved'].includes(d.status)&&!(s.contentCases||[]).some(c=>c.targetType==='document'&&c.targetId===id&&['restricted','appealed'].includes(c.status)));
export function providerProfile(s,providerId){return (s.providerProfiles||[]).findLast(r=>r.providerId===providerId&&r.status!=='superseded');}
export function providerApproved(s,pr,now){if(pr.sampleOnly===true)return true;const r=providerProfile(s,pr.id);return Boolean(r&&r.status==='approved'&&r.expires>now&&cleared(s,r.licenseId,pr.id)&&cleared(s,r.bankEvidenceId,pr.id));}
export function providerScope(s,l){const pr=s.providers.find(p=>p.id===l.providerId);if(pr?.sampleOnly)return true;const r=providerProfile(s,l.providerId);return Boolean(r&&[l.area,...(l.coverage?.areas||[])].every(area=>r.areas.includes(area.normalize('NFKC').trim()))&&(!l.serviceCode||r.serviceCodes.includes(l.serviceCode)));}
export function providerCovers(s,l,start,end){const pr=s.providers.find(p=>p.id===l.providerId);if(pr?.sampleOnly)return true;const r=providerProfile(s,l.providerId);if(!r||!providerScope(s,l))return false;if(l.kind==='sakani'&&l.purpose!=='visit')return true;
 let cursor=Date.parse(start)+14400000,stop=Date.parse(end)+14400000;if(stop<=cursor||stop-cursor>31*86400000)return false;
 while(cursor<stop){const date=new Date(cursor),midnight=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()),segmentEnd=Math.min(stop,midnight+86400000),lo=(cursor-midnight)/60000,hi=(segmentEnd-midnight)/60000;if(!r.hours.some(h=>h.day===date.getUTCDay()&&h.start<=lo&&h.end>=hi))return false;cursor=segmentEnd;}return true;
}
export function providerApproval(c){const {s,a,p,now,id,check,get,owner,admin,text,date,integer,emit}=c;
 switch(c.type){
 case 'provider.profileSubmit':{
  const pr=get(s,'providers',a.id);owner(a,pr.id);check(!s.orders.some(o=>[o.providerId,o.driverId].includes(a.id)&&o.status==='in_progress'),'provider-active-service');check(cleared(s,p.licenseId,a.id)&&cleared(s,p.bankEvidenceId,a.id)&&p.licenseId!==p.bankEvidenceId,'provider-evidence-required');check(/^\d{4}$/.test(p.bankLast4),'invalid-bank-last4');const expires=date(p.expires);check(expires>now,'documents-expired');
  check(Array.isArray(p.areas)&&p.areas.length>0&&p.areas.length<=63,'coverage-required');const areas=p.areas.map(x=>text(x,100).normalize('NFKC').trim());check(new Set(areas).size===areas.length,'duplicate-area');
  check(Array.isArray(p.serviceCodes)&&p.serviceCodes.length>0&&p.serviceCodes.every(code=>serviceCatalog.some(x=>x.code===code&&x.kind===pr.kind)),'service-not-authorized');
  check(Array.isArray(p.hours)&&p.hours.length>0&&p.hours.length<=14,'provider-hours-required');const hours=p.hours.map(h=>({day:integer(h.day,0,6),start:integer(h.start,0,1439),end:integer(h.end,1,1440)}));check(hours.every(h=>h.start<h.end)&&!hours.some((h,i)=>hours.some((x,j)=>j>i&&h.day===x.day&&h.start<x.end&&x.start<h.end)),'invalid-provider-hours');
  for(const r of s.providerProfiles.filter(r=>r.providerId===a.id&&r.status!=='superseded'))r.status='superseded';
  const r={id:id('provider-profile'),providerId:a.id,licenseId:p.licenseId,bankEvidenceId:p.bankEvidenceId,bankLast4:p.bankLast4,bankName:text(p.bankName,100),accountHolder:text(p.accountHolder,150),expires,areas,serviceCodes:[...new Set(p.serviceCodes)],hours,status:'pending',submittedAt:now};s.providerProfiles.push(r);pr.sampleOnly=false;pr.status='pending';for(const l of s.listings.filter(l=>l.providerId===a.id))l.status='paused';for(const o of s.orders.filter(o=>o.providerId===a.id&&['requested','accepted'].includes(o.status)))emit(o.customerId,'provider-review-pending',o.id);emit(a.id,'provider-profile-pending',r.id);return {id:r.id};
 }
 case 'provider.profileReview':{
  admin(a);const r=get(s,'providerProfiles',p.id);check(r.providerId!==a.id,'self-approval');check(r.status==='pending','invalid-transition');const decision=c.enumOf(p.decision,['approved','rejected']);if(decision==='approved'){check(p.licenseChecked===true&&p.bankChecked===true&&p.operationsChecked===true,'provider-checklist-required');check(r.expires>now&&cleared(s,r.licenseId,r.providerId)&&cleared(s,r.bankEvidenceId,r.providerId),'provider-evidence-required');}
  Object.assign(r,{status:decision,reviewedAt:now,reviewerId:a.id,reason:text(p.reason,1000)});emit(r.providerId,'provider-profile-'+decision,r.id);return {id:r.id};
 }
 default:return null;
 }}
