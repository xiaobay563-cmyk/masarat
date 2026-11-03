const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const amenities=[['water','الماء'],['electricity','الكهرباء'],['internet','الإنترنت'],['kitchen','المطبخ'],['laundry','الغسيل'],['parking','موقف السيارة'],['accessible','تسهيلات الوصول']];
const states={pending:'بانتظار المراجعة',approved:'مراجعة محلية معتمدة',rejected:'مرفوض',superseded:'استُبدل',revoked:'مسحوب'};
export function housingApprovalPanel(v,{panel,form,field,select,hidden,check}){
 const admin=v.me.role==='admin';let html='<h1>اعتماد إعلانات السكن</h1><p class="muted">أرفق إثبات حق التأجير وصور العقار في تبويب المستندات، واختر غرض «مستند مزود». بعد المراجعة التجريبية للملفات، أرسل الملف هنا. إثبات حق التأجير خاص؛ الصور المحددة فقط تتاح للمستخدمين بعد اعتماد الملف ونشر الإعلان. المراجعة المحلية ليست تحققًا رسميًا أو معاينة ميدانية.</p>';
 const docs=v.documents.filter(d=>d.ownerId===v.me.id&&d.purpose==='provider'&&['approved_demo','approved'].includes(d.status));
 for(const l of v.listings.filter(l=>l.kind==='sakani'&&l.providerId===v.me.id)){
  const photos='<label>صور العقار (حدد صورة واحدة على الأقل)<select multiple required name="photoIds">'+docs.filter(d=>d.mime.startsWith('image/')).map(d=>'<option value="'+esc(d.id)+'">'+esc(d.name)+'</option>').join('')+'</select></label>';
  html+=panel(esc(l.title),form('housing.submit',hidden('listingId',l.id)+select('rightBasis','صفة حق التأجير',[['owner','مالك العقار'],['authorized-agent','وكيل مخول'],['sublease','مستأجر مخول بالتأجير']])+select('rightDocumentId','إثبات حق التأجير',docs.map(d=>[d.id,d.name]))+field('rightReference','مرجع الإثبات الخاص')+field('expires','انتهاء صلاحية التفويض أو المراجعة (ISO)','text',new Date(Date.now()+90*86400000).toISOString())+photos+amenities.map(([k,label])=>select('amenity.'+k,label,[['included','مشمول'],['extra','برسم إضافي موضح'],['unavailable','غير متاح']])).join('')+field('description','تفاصيل المرافق والرسوم والقيود')+check('photoConsent','أوافق على نشر صور العقار المحددة وأؤكد خلوها من المستندات والبيانات الشخصية'),'إرسال للمراجعة'));
 }
 for(const d of v.housingDossiers){
  const l=v.listings.find(l=>l.id===d.listingId);let body='<p>'+esc(states[d.status])+' · نسخة الإعلان '+d.listingVersion+'</p><p>مرجع خاص: '+esc(d.rightReference)+' · الصلاحية '+esc(d.expires)+'</p><p>'+esc(d.description)+'</p>'+amenities.map(([k,label])=>'<p>'+label+': '+esc({included:'مشمول',extra:'برسم إضافي',unavailable:'غير متاح'}[d.amenities[k]])+'</p>').join('');
  body+=[d.rightDocumentId,...d.photoIds].map(id=>'<button type="button" data-preview-document="'+esc(id)+'">معاينة '+(id===d.rightDocumentId?'إثبات التأجير':'صورة العقار')+'</button>').join('');
  if(d.reason)body+='<p>سبب القرار: '+esc(d.reason)+'</p>';
  if(admin&&d.status==='pending')body+=form('housing.review',hidden('id',d.id)+select('decision','القرار',[['approved','اعتماد الملف محليًا'],['rejected','رفض']])+check('rightChecked','راجعت الإثبات وصفة المؤجر وصلاحيته')+check('photosChecked','راجعت صور العقار وملاءمتها للنشر')+check('amenitiesChecked','راجعت المرافق والرسوم والقيود')+field('reason','سبب القرار'),'حفظ المراجعة');
  if(admin&&d.status==='approved')body+=form('housing.revoke',hidden('id',d.id)+field('reason','سبب سحب الاعتماد'),'سحب الاعتماد وإيقاف الإعلان');
  html+=panel(esc(l?.title||d.listingId),body);
 }
 return html;
}
export function housingSummary(l){const h=l.housingOverview;if(!h)return '';return '<div><p>ملف السكن مراجع محليًا · لا يمثل معاينة رسمية</p><p>'+esc(h.description)+'</p>'+amenities.map(([k,label])=>'<span class="badge">'+label+': '+esc({included:'مشمول',extra:'برسم إضافي',unavailable:'غير متاح'}[h.amenities[k]])+'</span>').join('')+h.photoIds.map(id=>'<button type="button" data-preview-document="'+esc(id)+'">صورة العقار</button>').join('')+'</div>';}
