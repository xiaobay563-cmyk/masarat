import {serviceCatalog} from './service-catalog.mjs';
const fields={
 A01:[['subjects','المواد والمراحل التي يقدمها'],['qualifications','المؤهلات والخبرة'],['mode','حضوري أو عن بعد ومكان الخدمة']],
 A02:[['formats','الورق والطباعة والتجليد المتاح'],['turnaround','مدة التجهيز'],['privacy','سياسة سرية الملفات وحذفها']],
 A03:[['range','أصناف المستلزمات المتاحة'],['fulfilment','طريقة الاستلام والتوصيل'],['returns','سياسة الإرجاع']],
 A04:[['condition','معيار حالة المنتجات المستعملة'],['inspection','طريقة الفحص قبل الشراء'],['returns','سياسة الإرجاع']],
 A05:[['sizes','المقاسات والخامات'],['fitting','القياس والتعديلات'],['turnaround','مدة التجهيز']],
 A06:[['assets','الأجهزة وحالتها وملحقاتها'],['usage','شروط الاستعمال وإعادة الأصل'],['damage','سياسة التلف والتأمين']],
 A07:[['devices','الأجهزة والأعطال المشمولة'],['diagnosis','سياسة الفحص والتشخيص'],['warranty','ضمان الإصلاح وحدوده']],
 A08:[['systems','الأنظمة والخدمات المدعومة'],['access','طريقة الوصول بإذن العميل'],['privacy','حماية الحسابات والبيانات']],
 A09:[['languages','اللغات والتخصصات'],['turnaround','مدة التسليم والمراجعات'],['confidentiality','سرية النصوص']],
 A10:[['formats','المقاسات والدقة والصيغ'],['delivery','طريقة تسليم النسخ'],['privacy','حفظ المستندات وحذفها']],
 A11:[['facilities','المرافق والتجهيزات'],['occupancy','حدود الإشغال والاستعمال'],['access','الدخول وإتاحة الوصول']],
 A12:[['items','الأغراض المقبولة والمحظورة'],['coverage','نطاق التوصيل'],['liability','التلف والفقد وإثبات التسليم']],
 A13:[['menu','قائمة الوجبات والمكونات'],['allergens','بيان مسببات الحساسية'],['handling','الحفظ والتسليم']],
 A14:[['menu','خيارات الوجبات والمكونات والحساسية'],['schedule','الجدول والتوقف والتجديد'],['handling','الحفظ والتسليم']],
 A15:[['range','الأصناف والصلاحية'],['substitution','سياسة البدائل'],['delivery','التجهيز والتوصيل']],
 A16:[['fabrics','الأقمشة والمعالجات المقبولة'],['condition','توثيق حالة القطع'],['damage','التلف والفقد وإعادة القطع']],
 A17:[['scope','المهام والمواد المشمولة'],['access','الدخول وحماية الممتلكات'],['exclusions','الأعمال غير المشمولة']],
 A18:[['trades','التخصصات والأعمال المشمولة'],['parts','الفحص وقطع الغيار'],['warranty','الضمان وحدوده']],
 A19:[['scope','التحميل والنقل والتركيب'],['equipment','المركبة والمعدات والقدرة'],['damage','حماية الأثاث والتعويض']],
 A20:[['conditions','ظروف التخزين والحماية'],['items','الأغراض المقبولة والمحظورة'],['access','الاستلام والوصول والإعادة']],
 A21:[['eligibility','شروط الاستحقاق'],['benefit','تفاصيل الميزة وحدودها'],['redemption','الاستفادة والصلاحية']],
 A22:[['activity','النشاط والمستوى والمعدات'],['safety','السلامة والإشراف'],['ages','الأعمار والموافقات المطلوبة']],
 A23:[['duties','طبيعة العمل والمهام'],['eligibility','المؤهلات والأهلية'],['compensation','الأجر والساعات وشروطه']],
 A24:[['specialism','التخصص والمؤهلات'],['limits','نطاق الدعم وحدوده'],['privacy','الخصوصية وسياسة الطوارئ']]
};
export const publicationFields=code=>fields[code]||[];
export function publicationReady(l){const fs=publicationFields(l.serviceCode);if(l.kind==='aoun'&&!l.serviceCode)return l.sampleOnly===true;return !fs.length||l.publication?.serviceCode===l.serviceCode&&fs.every(([key])=>typeof l.publication.fields?.[key]==='string'&&l.publication.fields[key].trim().length>=3&&l.publication.fields[key].length<=1000);}
export function checkedPublication(code,value,check){const publication={serviceCode:code,fields:{}};check(value&&value.serviceCode===code,'publication-required');for(const [key] of publicationFields(code)){const v=value.fields?.[key];check(typeof v==='string'&&v.trim().length>=3&&v.length<=1000,'publication-required');publication.fields[key]=v.trim();}return publication;}
export function publicationCommand(c){if(!['publication.save','publication.classify'].includes(c.type))return null;const {s,a,p,now,id,check,get,owner,providerReady,emit}=c;const l=get(s,'listings',p.id);owner(a,l.providerId);providerReady(a.id);if(c.type==='publication.classify'){check(l.kind==='aoun'&&!l.serviceCode&&!l.sampleOnly,'classification-unavailable');check(!s.orders.some(o=>o.listingId===l.id&&!['completed','cancelled','rejected'].includes(o.status)),'listing-has-active-orders');const spec=serviceCatalog.find(x=>x.code===p.serviceCode&&x.kind==='aoun');check(spec&&s.servicePolicies.some(x=>x.code===spec.code&&x.providerId===a.id&&x.enabled),'service-not-authorized');l.serviceCode=spec.code;l.stock=spec.stock?c.integer(p.stock,0,100000):null;l.publication=null;l.version++;l.status='pending';return {id:l.id};}check(publicationFields(l.serviceCode).length,'specialized-listing-required');check(!s.orders.some(o=>o.listingId===l.id&&!['completed','cancelled','rejected'].includes(o.status)),'listing-has-active-orders');l.publication=checkedPublication(l.serviceCode,p.publication,check);l.version++;l.status='pending';emit(a.id,'publication-review-required',l.id);return {id:l.id};}
