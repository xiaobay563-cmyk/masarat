import {minorTemplates} from './core/care.mjs';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=x=>x?new Date(x).toLocaleString('ar-OM',{timeZone:'Asia/Muscat'}):'—';
export function carePanel(v,{actor,panel,form,field,select,hidden,check,act}){
 let html='<h1>موافقات الأسرة ومتابعة البلاغات</h1><p>الموافقة محددة بالخدمة والمستفيد وموعد الحجز. سحبها يمنع القبول والبدء والصعود الجديد، ولا يلغي الطلب أو يحرك الأموال تلقائيًا. إذا بدأت الرحلة، يبقى التسليم الآمن والتحقق من المستلم مطلوبين.</p>';
 for(const o of v.orders.filter(o=>o.consent&&[o.customerId,o.beneficiaryId].includes(actor))){
  let body='<p>المستفيد: '+esc(o.beneficiaryId)+' · '+esc(o.kind)+'</p><p>من '+time(o.consent.scope?.start||o.start)+' إلى '+time(o.consent.scope?.end||o.end)+'</p><p>الحالة: '+(o.consent.revokedAt?'مسحوبة':(o.consent.scope?.end||o.end)<=new Date().toISOString()?'انتهت المدة':'مسجلة؛ يلزم استمرار صلاحية الولاية')+'</p>';
  if(actor===o.customerId&&['requested','accepted','in_progress'].includes(o.status)){
   if(!o.consent.revokedAt)body+=form('guardian.revokeOrder',hidden('id',o.id)+field('reason','سبب السحب'),'سحب موافقة هذا الطلب');
   if(['requested','accepted'].includes(o.status))body+=form('guardian.renewOrder',hidden('id',o.id)+field('reason','سبب إعادة الموافقة')+check('confirmed','أوافق على الخدمة لهذا المستفيد طوال الموعد المبين'),'تأكيد موافقة جديدة');
  }
  if(actor===o.beneficiaryId&&!v.me.adult&&['requested','accepted','in_progress'].includes(o.status))body+='<p>رسائل جاهزة يراها ولي الأمر والمزود. لا تعد إثباتًا للصعود أو التسليم.</p>'+Object.entries(minorTemplates).map(([template,label])=>act('message.template',{orderId:o.id,template},esc(label))).join(' ');
  body+=v.messages.filter(m=>m.orderId===o.id&&m.template).map(m=>'<p>'+esc(m.text)+' · '+time(m.at)+'</p>').join('');html+=panel(esc(o.title),body);
 }
 if(v.me.role==='admin')html+=v.providers.filter(p=>p.kind==='sakani').map(p=>{const policy=v.supportPolicies.find(x=>x.providerId===p.id);return panel('مهل بلاغات '+esc(p.name),form('support.policy',hidden('providerId',p.id)+field('responseMinutes','مهلة الرد بالدقائق','number',policy?.responseMinutes||1440,'min="1" max="10080"')+field('resolutionMinutes','مهلة المعالجة بالدقائق','number',policy?.resolutionMinutes||4320,'min="1" max="43200"')+field('reason','سبب اختيار المهل'),'حفظ سياسة البلاغات الجديدة')+'<p>تثبت المهل عند فتح البلاغ؛ لا يغير التعديل مهل البلاغات القائمة. مهلة الرد للبلاغ العاجل لا تتجاوز 60 دقيقة. هذه إعدادات تشغيل محلية قابلة للتغيير.</p>');}).join('');
 if(v.me.role==='admin'||v.providers.some(p=>p.id===actor))html+=panel('متابعة المهل',act('ticket.checkDeadlines',{},'فحص المهل وتصعيد المتأخر')+'<p>يفحص المركز المهل كل دقيقة أثناء فتحه. التشغيل عند إغلاق التطبيق والإشعارات خارج الجهاز يحتاجان ربط الخادم.</p>');
 for(const t of v.tickets.filter(t=>t.sla)){
  const o=v.orders.find(o=>o.id===t.orderId);let body='<p>'+esc(t.text)+'</p><p>مسؤول المعالجة: '+esc(t.sla.assigneeId)+'</p><p>الرد قبل '+time(t.sla.responseBy)+' · المعالجة قبل '+time(t.sla.resolveBy)+'</p><p>أول رد: '+time(t.sla.respondedAt)+' · الإغلاق: '+time(t.sla.resolvedAt)+'</p><p>التصعيد: '+(t.escalations?.length||0)+' · '+(t.status==='resolved'?'مغلق':t.overdue?.length?'تجاوز المهلة ويحتاج التصعيد':t.escalations?.length?'تم التصعيد؛ المعالجة مستمرة':'تحت المتابعة')+'</p>';
  if(t.status!=='resolved'&&(v.me.role==='admin'||o?.providerId===actor))body+=form('ticket.assign',hidden('id',t.id)+select('assigneeId','مسؤول المعالجة',[[o.providerId,'مزود الخدمة'],...v.supportAssignees.filter(u=>u.id!==o.providerId).map(u=>[u.id,u.name])])+field('reason','سبب الإسناد'),'إسناد دون تغيير المهلة')+form('ticket.update',hidden('id',t.id)+select('status','الحالة',[['in_progress','قيد المعالجة'],['resolved','تم الحل'],['open','مفتوح']])+field('text','الرد وإجراء المعالجة'),'تسجيل الرد');
  html+=panel('بلاغ '+esc(t.id),body);
 }
 return html;
}
