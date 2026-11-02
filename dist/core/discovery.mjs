import {providerApproved,providerCovers,providerScope} from './provider-approval.mjs';
import {housingReady} from './housing-approval.mjs';
import {publicationReady} from './publication.mjs';
import {contentBlocked} from './content-policy.mjs';
export const normalizeSearch=value=>String(value||'').normalize('NFKC').replace(/[أإآٱ]/g,'ا').replace(/[ى]/g,'ي').replace(/ة/g,'ه').replace(/[\u064B-\u065F\u0670ـ]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
export function publicListing(s,l,now){return providerScope(s,l)&&housingReady(s,l,now)&&l.status==='active'&&publicationReady(l)&&!contentBlocked(s,'listing',l.id)&&l.windows.some(w=>w.end>now)&&s.providers.some(p=>p.id===l.providerId&&p.status==='approved'&&providerApproved(s,p,now)&&p.documents.length&&p.documents.every(d=>d.expires>now))&&s.users.some(u=>u.id===l.providerId&&!u.disabled);}
export function discover(s,q={},now=new Date().toISOString()){
 if(q.kind&&!['aoun','darb','sakani'].includes(q.kind))throw Error('invalid-service');
 const quantity=Number(q.quantity||1),min=Number(q.minPriceBaisa||0),max=q.maxPriceBaisa==null||q.maxPriceBaisa===''?100000000:Number(q.maxPriceBaisa);
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>100||!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min<0||max<min)throw Error('invalid-number');
 const area=normalizeSearch(q.area),tokens=normalizeSearch(q.query).split(' ').filter(Boolean);let start,end;
 if(q.start||q.end){start=new Date(q.start).toISOString();end=new Date(q.end).toISOString();if(start<now||end<=start)throw Error('invalid-period');}
 const listings=s.listings.filter(l=>{if(!publicListing(s,l,now)||q.kind&&l.kind!==q.kind||q.serviceCode&&l.serviceCode!==q.serviceCode||l.priceBaisa<min||l.priceBaisa>max||l.capacity<quantity)return false;
 const areas=l.coverage?.areas||[l.area];if(area&&!areas.some(a=>normalizeSearch(a)===area))return false;
 const hay=normalizeSearch([l.title,l.description,...areas].join(' '));if(tokens.some(t=>!hay.includes(t)))return false;
 if(l.stock!=null&&s.orders.filter(o=>o.listingId===l.id&&!['cancelled','rejected'].includes(o.status)).reduce((n,o)=>n+o.quantity,0)+quantity>l.stock)return false;
 if(start){if(!providerCovers(s,l,start,end))return false;const bufferedEnd=new Date(Date.parse(end)+(l.bufferMinutes||0)*60000).toISOString();if(!l.windows.some(w=>w.start<=start&&w.end>=bufferedEnd))return false;
 const rows=[...s.orders.filter(o=>o.listingId===l.id&&!['cancelled','rejected'].includes(o.status)&&!(o.status==='requested'&&o.acceptBy&&o.acceptBy<=now)).map(o=>({...o,end:new Date(Date.parse(o.end)+(o.terms?.bufferMinutes||0)*60000).toISOString()})),...(s.seatHolds||[]).filter(h=>h.listingId===l.id&&h.status==='held'&&h.expires>now)];
 const events=[[start,quantity],[bufferedEnd,-quantity]];for(const o of rows)if(o.start<bufferedEnd&&start<o.end)events.push([o.start<start?start:o.start,o.quantity],[o.end>bufferedEnd?bufferedEnd:o.end,-o.quantity]);events.sort((a,b)=>a[0].localeCompare(b[0])||a[1]-b[1]);let used=0;for(const [,n]of events){used+=n;if(used>l.capacity)return false;}}
 return true;}).sort((a,b)=>q.sort==='price-desc'?b.priceBaisa-a.priceBaisa:q.sort==='price-asc'?a.priceBaisa-b.priceBaisa:a.title.localeCompare(b.title,'ar'));
 return {listings,message:listings.length?'':'لا توجد خدمة معتمدة تطابق المنطقة والفلاتر الآن. يمكنك تسجيل طلب انتظار للتنبيه عند توفرها.',count:listings.length};
}
export function discoveryCommand(c){const {s,a,p,now,id,check,get,text,integer,owner,providerReady,emit}=c;
 switch(c.type){
 case 'coverage.configure':{const l=get(s,'listings',p.id);owner(a,l.providerId);providerReady(a.id);check(Array.isArray(p.areas)&&p.areas.length>0&&p.areas.length<=50,'coverage-required');check(!s.orders.some(o=>o.listingId===l.id&&!['completed','cancelled','rejected'].includes(o.status)),'listing-has-active-orders');const areas=p.areas.map(x=>text(x,100));check(new Set(areas.map(normalizeSearch)).size===areas.length,'duplicate-area');l.coverage={areas};l.version++;l.status='pending';return {id:l.id};}
 case 'coverage.request':{check(['student','teacher','parent'].includes(a.role),'customer-required');const query={kind:text(p.kind,10),area:text(p.area,100),query:typeof p.query==='string'?p.query.slice(0,200):'',quantity:integer(p.quantity||1,1,100)};check(discover(s,query,now).count===0,'coverage-available');check(!s.coverageRequests.some(r=>r.customerId===a.id&&r.status!=='cancelled'&&normalizeSearch(r.query.area)===normalizeSearch(query.area)&&r.query.kind===query.kind),'coverage-request-exists');const r={id:id('coverage'),customerId:a.id,query,status:'waiting',created:now,notifiedIds:[]};s.coverageRequests.push(r);return {id:r.id};}
 case 'coverage.cancel':{const r=get(s,'coverageRequests',p.id);owner(a,r.customerId);check(r.status!=='cancelled','invalid-transition');r.status='cancelled';return {id:r.id};}
 case 'coverage.refresh':{let count=0;for(const r of s.coverageRequests.filter(r=>r.status!=='cancelled'&&(r.customerId===a.id||a.role==='admin'))){const ids=discover(s,r.query,now).listings.map(l=>l.id);r.status=ids.length?'available':'waiting';r.matches=ids;r.checkedAt=now;const fresh=ids.filter(id=>!r.notifiedIds.includes(id));if(fresh.length){r.notifiedIds.push(...fresh);emit(r.customerId,'coverage-available',r.id);count++;}}return {count};}
 default:return null;
 }}
