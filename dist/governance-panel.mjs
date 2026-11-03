import {serviceCatalog} from './core/service-catalog.mjs';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>(n/1000).toFixed(3)+' ر.ع';
const label=s=>({open:'مفتوح',proposed:'اقتراح تسوية',settled:'سوّي بالموافقة',pending:'بانتظار القرار',disputed:'معترض عليه',withdrawn:'مسحوب',accepted:'مقبول'})[s]||s;
export function governancePanel(v,{actor,panel,form,field,select,hidden,act}){
 const admin=v.me.role==='admin',now=new Date().toISOString(),later=new Date(Date.now()+30*86400000).toISOString();
 const reason=()=>field('reason','سبب الإجراء');
 const evidence=o=>'<label>مستندات إثبات معتمدة (اختياري)<select multiple name="evidenceIds">'+v.documents.filter(d=>d.ownerId===actor&&d.orderId===o.id&&['approved_demo','approved'].includes(d.status)&&d.purpose==='order').map(d=>'<option value="'+esc(d.id)+'">'+esc(d.name)+'</option>').join('')+'</select></label>';
 let html='<h1>جودة الخدمات وتسوية الاعتراضات</h1><p class="muted">المعاينات والقرارات سجلات محلية. التسوية اقتراح من مراجع مستقل، ولا تُصرف الوديعة بالمحاكاة إلا بموافقة الطرفين. ليست حكمًا قضائيًا أو تحققًا ميدانيًا فعليًا.</p>';
 for(const l of v.listings.filter(l=>l.kind==='sakani')){
  const i=l.inspection;
  html+=panel(esc(l.title),i?'<p>معاينة مسجلة محليًا: '+esc(i.authority)+' · '+esc(i.inspector)+'</p><p>التاريخ: '+esc(i.inspectedAt)+' · الصلاحية: '+esc(i.expires)+'</p>':'<p>لا توجد معاينة سارية لهذه النسخة من الإعلان.</p>');
  if(admin)html+=panel('تسجيل معاينة: '+esc(l.title),form('inspection.record',hidden('id',l.id)+field('inspector','اسم المعاين')+field('authority','الجهة المنفذة')+field('reference','مرجع تقرير المعاينة')+field('inspectedAt','تاريخ المعاينة ISO','text',now)+field('expires','انتهاء المعاينة','text',later),'حفظ سجل المعاينة')+v.inspections.filter(i=>i.listingId===l.id&&i.status==='active').map(i=>form('inspection.revoke',hidden('id',i.id)+reason(),'سحب سجل المعاينة')).join(''));
 }
 for(const l of v.listings.filter(l=>l.providerId===actor&&l.kind==='aoun'&&l.stock==null)){
  const spec=serviceCatalog.find(s=>s.code===l.serviceCode);if(spec?.delivery||spec?.asset)continue;
  html+=panel('سياسة الغياب: '+esc(l.title),form('absence.configure',hidden('id',l.id)+field('graceMinutes','مهلة الانتظار بالدقائق','number',l.absencePolicy?.graceMinutes??15,'min="0" max="120"')+field('feeBaisa','رسم الغياب للوحدة بالبيسة','number',l.absencePolicy?.feeBaisa||0,'min="0" max="'+l.priceBaisa+'"')+field('notice','الشروط المعروضة للعميل','text',l.absencePolicy?.notice||'تسجيل الغياب بعد المهلة مع حق الطرف الآخر في الاعتراض'),'إرسال السياسة للمراجعة'));
 }
 for(const o of v.orders.filter(o=>[o.customerId,o.providerId].includes(actor))){
  let body='',r=o.absence;
  if(o.kind==='aoun'&&!o.requiresDelivery&&!o.requiresAsset&&o.status==='accepted'){
   body+='<p>سياسة الحجز: انتظار '+(o.terms.absencePolicy?.graceMinutes??15)+' دقيقة · رسم الوحدة '+money(o.terms.absencePolicy?.feeBaisa||0)+'</p>';
   if(!r||r.status==='withdrawn')body+=form('absence.report',hidden('orderId',o.id)+reason()+evidence(o),'تسجيل غياب الطرف الآخر');
   if(r){body+='<p>البلاغ: '+esc(label(r.status))+' · '+esc(r.reason)+'</p>';if(r.status==='pending'&&r.reviewerId===actor)body+=form('absence.decide',hidden('orderId',o.id)+hidden('absenceId',r.id)+select('decision','قرار الغياب',[['accepted','أقر الغياب وإلغاء الجلسة بالرسم الموضح'],['rejected','أعترض وأفتح بلاغًا']])+reason(),'تسجيل القرار');if(['pending','disputed'].includes(r.status)&&r.reporterId===actor)body+=form('absence.withdraw',hidden('orderId',o.id)+hidden('absenceId',r.id)+reason(),'سحب بلاغ الغياب وإتاحة متابعة الموعد');}
  }
  const d=v.contracts.find(c=>c.orderId===o.id&&c.deposit)?.deposit||o.rentalDeposit;
  if(d?.status==='held'&&d.proposal?.status==='rejected'&&!v.disputes.some(r=>r.orderId===o.id&&r.status!=='settled'))body+=form('dispute.open',hidden('orderId',o.id)+reason()+evidence(o),'فتح نزاع على تسوية التأمين');
  if(body)html+=panel(esc(o.title)+' · '+esc(o.id),body);
 }
 for(const r of v.disputes){
  const o=v.orders.find(o=>o.id===r.orderId),party=[r.customerId,r.providerId].includes(actor),p=r.proposal;
  let body='<p>'+esc(r.reason)+' · '+esc(label(r.status))+'</p><p>المراجع: '+esc(r.reviewerId||'لم يسند')+'</p>'+r.evidence.map(e=>'<p>'+esc(e.by)+': '+esc(e.note)+' · '+e.ids.length+' مستند</p>').join('');
  if(r.status==='open'){
   if(party)body+=form('dispute.evidence',hidden('id',r.id)+reason()+evidence(o),'إضافة رد وإثبات');
   if(admin)body+=form('dispute.assign',hidden('id',r.id)+hidden('reviewerId',actor)+reason(),'إسناد المراجعة لحساب الإدارة الحالي');
   if(admin&&r.reviewerId===actor)body+=form('dispute.propose',hidden('id',r.id)+field('deductionBaisa','الخصم المقترح بالبيسة','number',0,'min="0"')+reason(),'عرض التسوية على الطرفين');
  }
  if(p){body+='<p>النسخة '+p.version+' · خصم '+money(p.deductionBaisa)+' · رد '+money(p.refundBaisa)+'</p><p>'+esc(p.reason)+' · الموافقات '+p.acceptances.length+'/2</p>';if(r.status==='proposed'&&party&&!p.acceptances.includes(actor))body+=form('dispute.decide',hidden('id',r.id)+hidden('expectedVersion',r.version)+hidden('testMode',true)+select('decision','القرار',[['accepted','أوافق على التسوية'],['rejected','أرفض وأعيد المراجعة']])+reason(),'تسجيل القرار');}
  html+=panel('نزاع التأمين · '+esc(r.orderId),body);
 }
 for(const payment of v.payments.filter(p=>p.status==='pending_verification')){
  html+=panel('الدفع قيد التحقق · '+esc(payment.orderId),'<p>لم يُحسم الدفع. تعذر العودة من صفحة الدفع لا يعني فشل التحصيل. لا تعد المحاولة حتى التحقق.</p>'+(admin?form('payment.verify.simulate',hidden('id',payment.id)+hidden('testMode',true)+field('reference','مرجع استجابة الاختبار')+field('amountBaisa','المبلغ بالبيسة','number',payment.amountBaisa)+field('currency','العملة','text','OMR')+select('status','نتيجة التحقق',[['captured','تم التحصيل بالمحاكاة'],['failed','ثبت عدم التحصيل بالمحاكاة']]),'تسجيل نتيجة التحقق المحلية'):''));
 }
 if(admin){html+=panel('مطابقة مالية محلية','<p>أدخل كشف اختبار بصيغة JSON. الحقول: type (payment أو refund)، localId، reference، amountBaisa، currency. لا يتصل هذا الإجراء بمصرف ولا يعمل تلقائيًا يوميًا.</p>'+form('reconciliation.run',hidden('testMode',true)+field('day','اليوم بتوقيت عُمان','date',new Date(Date.now()+4*3600000).toISOString().slice(0,10))+field('source','وصف مصدر الكشف')+'<label>صفوف الكشف JSON<textarea name="rows" required rows="5">[]</textarea></label>','فحص المطابقة'));
  html+=v.reconciliations.map(r=>panel('كشف '+esc(r.day),'<p>'+esc(r.source)+' · '+r.rows.length+' صف · '+r.issues.length+' ملاحظة</p>'+r.issues.map(i=>'<p>'+esc(({ 'missing-reference':'مرجع كشف مفقود','duplicate-reference':'مرجع كشف مكرر','unmatched-statement':'حركة كشف دون سجل مطابق','duplicate-local':'السجل مرتبط بأكثر من حركة','amount-currency-mismatch':'اختلاف المبلغ أو العملة','orphan-payment':'حركة دون طلب','orphan-refund':'استرداد دون دفعة','missing-statement':'حركة محلية غير موجودة في الكشف','pending-verification':'دفع قيد التحقق'})[i.kind])+' · '+esc(i.reference)+'</p>').join(''))).join('');
 }
 return html;
}
