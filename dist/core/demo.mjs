import {emptyState,execute} from './domain.mjs';
export function demoState(clock=new Date().toISOString()){
 let s=emptyState();s.mode='demo';
 s.users=[['student','طالب تجريبي','student',true],['teacher','معلم تجريبي','teacher',true],['parent','ولي أمر تجريبي','parent',true],['child','طالب قاصر تجريبي','student',false],['provider','مزود عون','provider',true],['owner','مشغل درب','owner',true],['driver','سائق تجريبي','driver',true],['landlord','مزود سكني','landlord',true],['admin','مدير التجربة','admin',true]].map(([id,name,role,adult])=>({id,name,role,adult,disabled:false}));
 const now=new Date(clock),end=new Date(now.getTime()+365*86400000).toISOString();
 let n=0;const run=(who,type,payload)=>{s=execute(s,who,{key:'seed-'+(++n),type,payload},clock).state;};
 for(const [who,kind] of [['provider','aoun'],['owner','darb'],['driver','darb'],['landlord','sakani']]){
  run(who,'provider.submit',{kind,documents:[{kind:'وثيقة اختبار',reference:'DEMO-ONLY',expires:end}]});s.providers.find(p=>p.id===who).sampleOnly=true;run('admin','provider.review',{id:who,decision:'approved',reason:'اعتماد بيانات محاكاة فقط'});
 }
 for(const [who,kind,title,price,capacity] of [['provider','aoun','طباعة وتجليد',800,1],['owner','darb','رحلة مجدولة',1500,4],['landlord','sakani','حجز غرفة خاصة',95000,1]]){
  run(who,'listing.save',{kind,title,description:'خدمة محلية للتجربة بدون دفع أو مراسلة خارجية',area:'مسقط',priceBaisa:price,capacity,cancellationHours:24,cancellationFeeBaisa:0,windows:[{start:clock,end}]});
  if(kind==='aoun'||kind==='sakani')s.listings.at(-1).sampleOnly=true;
  run('admin','listing.review',{id:s.listings.at(-1).id,decision:'active',reason:'اعتماد عرض تجريبي'});
 }
 run('owner','resource.save',{type:'vehicle',label:'مركبة اختبار 01',capacity:4,expires:end,status:'available'});
 return s;
}
