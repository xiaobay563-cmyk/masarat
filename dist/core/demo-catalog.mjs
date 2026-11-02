import {hydrateFinancialDisclosures} from './checkout.mjs';
import {execute} from './domain.mjs';
const definitions=[
 ['print','provider','aoun','الطباعة والتجليد',800,100,'service'],['tutor','provider','aoun','حجز مدرس خصوصي',8000,1,'service'],['laundry','provider','aoun','غسيل وكي الملابس',2500,5,'service'],['meal','provider','aoun','وجباتك اليومية',1800,20,'service'],['repair','provider','aoun','صيانة الأجهزة',3000,1,'service'],['moving','provider','aoun','نقل وتجهيز السكن',12000,1,'service'],
 ['ride-0','owner','darb','رحلة خاصة',2500,4,'service'],['ride-1','owner','darb','مقعد على خط',1000,12,'service'],['ride-2','owner','darb','مركبة مهيأة',3500,2,'service'],
 ['visit-h1','landlord','sakani','معاينة إقامة النخيل',0,1,'visit'],['visit-h2','landlord','sakani','معاينة سكن الواحة',0,1,'visit'],['visit-h3','landlord','sakani','معاينة استوديو السكينة',0,1,'visit'],['visit-h4','landlord','sakani','معاينة إقامة الأفق',0,1,'visit']];
export function upgradeDemo(input,clock=new Date().toISOString()){
 let s=structuredClone(input);if(s.mode!=='demo')throw Error('simulation-only');if(s.demoCatalogVersion===5)return s;
 // Mark only unchanged bundled fixtures; user offers and approval profiles are never exempted.
 for(const pr of s.providers)if(pr.sampleOnly===undefined&&['provider','owner','driver','landlord'].includes(pr.id)&&pr.documents.length===1&&pr.documents[0].reference==='DEMO-ONLY'&&pr.documents[0].kind==='وثيقة اختبار'&&!(s.providerProfiles||[]).some(r=>r.providerId===pr.id))pr.sampleOnly=true;
 for(const l of s.listings)if(l.kind==='sakani'&&l.sampleOnly!==true&&l.version===1&&!(s.housingDossiers||[]).some(r=>r.listingId===l.id)&&((l.providerId==='landlord'&&l.title==='حجز غرفة خاصة'&&l.description==='خدمة محلية للتجربة بدون دفع أو مراسلة خارجية')||definitions.some(d=>d[0]===l.catalogKey&&d[3]===l.title&&l.description==='عرض محلي توضيحي لا يمثل مزودًا فعليًا')))l.sampleOnly=true;
 if(s.demoCatalogVersion===4){s.demoCatalogVersion=5;return s;}hydrateFinancialDisclosures(s);if(s.demoCatalogVersion===3){s.demoCatalogVersion=5;return s;}
 if(!s.users.some(u=>u.id==='content-reviewer'))s.users.push({id:'content-reviewer',name:'مراجع المحتوى المستقل',role:'admin',adult:true,disabled:false});
 if(s.demoCatalogVersion===2){s.demoCatalogVersion=5;return s;}
 // Migrate only the bundled local examples; user-created generic offers must be classified.
 for(const l of s.listings.filter(l=>l.kind==='aoun'&&!l.serviceCode&&(definitions.some(d=>d[0]===l.catalogKey&&d[3]===l.title)||l.providerId==='provider'&&l.title==='طباعة وتجليد'&&l.description==='خدمة محلية للتجربة بدون دفع أو مراسلة خارجية')))l.sampleOnly=true;
 if(s.demoCatalogVersion===1){s.demoCatalogVersion=5;return s;}
 if(!s.users.some(u=>u.id==='reviewer'))s.users.push({id:'reviewer',name:'مراجع التسويات التجريبي',role:'admin',adult:true,disabled:false});
 const end=new Date(Date.parse(clock)+365*86400000).toISOString();
 for(const [catalogKey,who,kind,title,price,capacity,purpose] of definitions){
  if(s.listings.some(l=>l.catalogKey===catalogKey))continue;
  s=execute(s,who,{type:'listing.save',key:'catalog05-'+catalogKey,payload:{catalogKey,purpose,kind,title,description:'عرض محلي توضيحي لا يمثل مزودًا فعليًا',area:'مسقط',priceBaisa:price,capacity,cancellationHours:24,cancellationFeeBaisa:0,windows:[{start:clock,end}]}},clock).state;
  if(kind==='aoun'||kind==='sakani')s.listings.at(-1).sampleOnly=true;
  s=execute(s,'admin',{type:'listing.review',key:'catalog05-approve-'+catalogKey,payload:{id:s.listings.at(-1).id,decision:'active',reason:'عرض محاكاة الإصدار 0.5'}},clock).state;
 }
 s.demoCatalogVersion=5;return s;
}
