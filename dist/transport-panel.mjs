import {searchTransport} from './core/transport.mjs';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sample={pickupPoint:{lat:23.588,lng:58.411},destinationPoint:{lat:23.615,lng:58.48}};
export function coordinateFields(field,value=sample){return ['pickupPoint','destinationPoint'].map((key,i)=>field(key+'.lat',(i?'الوجهة':'الانطلاق')+' — خط العرض','number',value[key].lat,'step="any" min="-90" max="90"')+field(key+'.lng',(i?'الوجهة':'الانطلاق')+' — خط الطول','number',value[key].lng,'step="any" min="-180" max="180"')).join('');}
export function transportPanel(snapshot,state,query,h){
 const {panel,form,field,hidden,select,check,act,serviceFields,actor}=h;
 const now=Date.now(),q=query||{...sample,start:new Date(now+3600000).toISOString(),end:new Date(now+7200000).toISOString(),quantity:1};
 let html='<h1>رحلات درب والمقاعد المؤقتة</h1><p class="muted">مطابقة تقريبية للمسافة المباشرة قرب نقطتي الرحلة، وليست حسابًا لمسار الطرق أو تتبعًا مباشرًا. الإحداثيات الافتراضية مثال في مسقط؛ عدّلها لموقعك.</p>';
 if(['owner','driver'].includes(snapshot.me.role))html+=snapshot.listings.filter(l=>l.providerId===actor&&l.kind==='darb').map(l=>panel(esc(l.title),form('route.save',hidden('id',l.id)+coordinateFields(field,l.route||sample)+field('radiusKm','نطاق الالتقاط والوصول بالكيلومتر','number',l.route?.radiusKm||5,'min="0.1" max="50" step="0.1"'),'إرسال المسار لاعتماد الإدارة')+'<p class="muted">تعديل نقاط الرحلة يعيد العرض للمراجعة. لا يمكن تعديله أثناء وجود طلبات أو مقاعد محجوزة.</p>')).join('');
 html+=panel('ابحث عن رحلة',form('transport.search',coordinateFields(field,q)+field('start','وقت الانطلاق','text',q.start)+field('end','نهاية الرحلة','text',q.end)+field('quantity','المقاعد','number',q.quantity,'min="1" max="100"'),'عرض الرحلات المطابقة'));
 if(query){
  let matches=[];try{matches=searchTransport(state,q);}catch{html+='<p class="muted">حدّث موعد البحث ثم أعد المحاولة.</p>';}
  html+=matches.length?matches.map(m=>{
   const l=snapshot.listings.find(l=>l.id===m.listingId);if(!l)return '';
   return panel(esc(m.title),'<p>المتاح: '+m.availableSeats+' · السعر: '+(m.priceBaisa/1000).toFixed(3)+' ر.ع</p><p>بعد الانطلاق: '+m.pickupKm.toFixed(2)+' كم · بعد الوجهة: '+m.destinationKm.toFixed(2)+' كم</p>'+form('seat.hold',hidden('listingId',m.listingId)+hidden('start',q.start)+hidden('end',q.end)+hidden('quantity',q.quantity)+hidden('expectedPriceBaisa',m.priceBaisa)+['pickupPoint','destinationPoint'].map(k=>hidden(k+'.lat',q[k].lat)+hidden(k+'.lng',q[k].lng)).join('')+field('pickup','وصف نقطة الالتقاء')+field('destination','وصف نقطة الوصول')+select('beneficiaryId','المستفيد',[[actor,'أنا'],...(snapshot.me.role==='parent'?[['child','الطالب القاصر التجريبي']]:[])])+(snapshot.me.role==='parent'?check('guardianConsent','أوافق على نقل المستفيد المحدد'):'')+serviceFields(l.serviceCode,{field,select,documents:snapshot.documents,actor}),'حجز المقاعد لخمس دقائق'));
  }).join(''):'<p class="muted">لا توجد رحلة معتمدة تطابق النقطتين والوقت والمقاعد. يمكن لمشغل درب إضافة نقاط رحلة ثم اعتمادها من الإدارة.</p>';
 }
 html+=panel('مقاعدي المؤقتة','<p>الحجز المؤقت لا ينشئ دفعة. أكّد خلال خمس دقائق أو قبل الانطلاق، أيهما أقرب. الطلب المؤكد يظل بانتظار قبول المزود.</p>'+snapshot.seatHolds.map(x=>'<article class="card"><h3>'+esc(snapshot.listings.find(l=>l.id===x.listingId)?.title||'رحلة')+'</h3><p>'+x.quantity+' مقعد · '+esc(({held:'محجوز مؤقتًا',released:'محرر',expired:'انتهت المهلة',confirmed:'تحوّل إلى طلب'})[x.status]||x.status)+'</p>'+(x.status==='held'?'<p data-hold-expires="'+esc(x.expires)+'"></p>'+act('seat.confirm',{id:x.id},'تأكيد الطلب')+' '+act('seat.release',{id:x.id},'تحرير المقاعد'):x.orderId?'<p>مرجع الطلب: '+esc(x.orderId)+'</p>':'')+'</article>').join(''));
 return html;
}
