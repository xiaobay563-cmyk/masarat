export function busyDelivery(s,courierId,start,end){return (s.deliveryJobs||[]).some(j=>j.courierId===courierId&&j.status==='planned'&&j.start<end&&start<j.end&&s.orders.some(o=>o.id===j.orderId&&['accepted','in_progress'].includes(o.status)));}
export function deliveryCommand(c){const {s,a,p,now,id,check,text,date,enumOf,get,owner,providerReady,emit}=c;
 switch(c.type){
 case 'delivery.plan':{
  const o=get(s,'orders',p.orderId);owner(a,o.customerId);check(o.requiresDelivery&&['requested','accepted'].includes(o.status),'delivery-plan-unavailable');
  if(o.deliveryPlan)check(p.expectedVersion===o.deliveryPlan.version,'version-conflict');
  check(Array.isArray(p.jobs)&&p.jobs.length===2,'two-delivery-jobs-required');const version=(o.deliveryPlan?.version||0)+1;
  const jobs=['pickup','return'].map((phase,i)=>{const j=p.jobs[i];check(j.phase===phase,'invalid-delivery-phase');const start=date(j.start),end=date(j.end);check(start>=o.start&&end<=o.end&&end>start&&end>now,'invalid-period');return {id:id('delivery-'+phase),orderId:o.id,planVersion:version,customerId:o.customerId,providerId:o.providerId,title:o.title,phase,origin:text(j.origin,500),destination:text(j.destination,500),recipient:text(j.recipient,150),start,end,status:'planned',courierId:o.providerId};});check(jobs[0].end<=jobs[1].start,'delivery-window-overlap');
  for(const j of s.deliveryJobs.filter(j=>j.orderId===o.id&&j.status!=='completed')){j.status='superseded';delete j.code;}
  o.deliveryPlan={version,status:'pending',created:now,by:a.id};s.deliveryJobs.push(...jobs);emit(o.providerId,'delivery-plan-proposed',o.id);return {id:o.id};
 }
 case 'delivery.planDecide':{
  const o=get(s,'orders',p.orderId);owner(a,o.providerId);providerReady(a.id);check(['requested','accepted'].includes(o.status)&&o.deliveryPlan?.status==='pending'&&p.expectedVersion===o.deliveryPlan.version,'version-conflict');o.deliveryPlan.status=enumOf(p.decision,['accepted','rejected']);o.deliveryPlan.reason=text(p.reason,1000);o.deliveryPlan.decidedAt=now;emit(o.customerId,'delivery-plan-'+o.deliveryPlan.status,o.id);return {id:o.id};
 }
 case 'delivery.planWithdraw':{
  const o=get(s,'orders',p.orderId);owner(a,o.customerId);check(['requested','accepted'].includes(o.status)&&o.deliveryPlan&&o.deliveryPlan.status!=='withdrawn','invalid-transition');check(p.expectedVersion===o.deliveryPlan.version,'version-conflict');o.deliveryPlan.status='withdrawn';o.deliveryPlan.reason=text(p.reason,1000);for(const j of s.deliveryJobs.filter(j=>j.orderId===o.id&&j.planVersion===o.deliveryPlan.version)){j.status='cancelled';delete j.code;}return {id:o.id};
 }
 case 'delivery.assign':{
  const j=get(s,'deliveryJobs',p.id),o=get(s,'orders',j.orderId);owner(a,o.providerId);providerReady(a.id);check(['accepted','in_progress'].includes(o.status)&&o.deliveryPlan?.status==='accepted'&&o.deliveryPlan.version===j.planVersion&&j.status==='planned','invalid-transition');
  const user=get(s,'users',p.courierId);check(!user.disabled&&(user.id===o.providerId||user.role==='driver'),'courier-required');providerReady(user.id);check(user.available!==false,'driver-unavailable');
  check(!s.deliveryJobs.some(x=>x.id!==j.id&&x.courierId===user.id&&x.status==='planned'&&s.orders.some(q=>q.id===x.orderId&&['accepted','in_progress'].includes(q.status))&&x.start<j.end&&j.start<x.end),'assignment-conflict');
  check(!s.orders.some(x=>x.driverId===user.id&&!['cancelled','rejected','completed'].includes(x.status)&&x.start<j.end&&j.start<x.end),'assignment-conflict');j.assignmentHistory??=[];j.assignmentHistory.push({at:now,by:a.id,previous:j.courierId,reason:text(p.reason,1000)});j.courierId=user.id;delete j.code;emit(user.id,'delivery-assigned',j.id);return {id:j.id};
 }
 case 'delivery.issueCode':{
  const j=get(s,'deliveryJobs',p.id),o=get(s,'orders',j.orderId);owner(a,j.customerId);check(o.status==='in_progress'&&o.deliveryPlan?.status==='accepted'&&j.planVersion===o.deliveryPlan.version&&j.status==='planned','invalid-transition');check(j.start<=now&&now<j.end,'outside-delivery-window');check(j.phase==='pickup'||s.deliveryJobs.some(x=>x.orderId===o.id&&x.planVersion===j.planVersion&&x.phase==='pickup'&&x.status==='completed'),'pickup-required');check(typeof p.token==='string'&&/^\d{6}$/.test(p.token),'invalid-token');j.code={token:p.token,issuedAt:now,by:a.id,attempts:0,expires:new Date(Math.min(Date.parse(j.end),Date.parse(now)+600000)).toISOString()};return {id:j.id};
 }
 case 'delivery.verify':{
  const j=get(s,'deliveryJobs',p.id),o=get(s,'orders',j.orderId);owner(a,j.courierId);providerReady(a.id);check(o.status==='in_progress'&&o.deliveryPlan?.status==='accepted'&&j.planVersion===o.deliveryPlan.version&&j.status==='planned','invalid-transition');check(j.start<=now&&now<j.end,'outside-delivery-window');check(j.code&&j.code.expires>now&&j.code.attempts<5,'delivery-code-required');check(p.confirmed===true,'confirmation-required');
  if(j.code.token!==p.token){j.code.attempts++;if(j.code.attempts>=5)delete j.code.token;return {id:j.id,verified:false};}
  check(text(p.recipient,150)===j.recipient,'recipient-mismatch');check(j.phase==='pickup'||s.deliveryJobs.some(x=>x.orderId===o.id&&x.planVersion===j.planVersion&&x.phase==='pickup'&&x.status==='completed'),'pickup-required');
  const issuedAt=j.code.issuedAt;delete j.code;j.status='completed';j.completedAt=now;j.confirmedBy=a.id;j.note=text(p.note,1000);
  s.deliverySteps.push({id:id('verified-delivery'),orderId:o.id,jobId:j.id,phase:j.phase,confirmations:{[o.customerId]:{at:issuedAt,note:'رمز تحقق صادر من العميل'},[o.providerId]:{at:now,note:'تحقق المهمة بواسطة '+a.id}}});emit(o.customerId,'delivery-'+j.phase+'-completed',j.id);emit(o.providerId,'delivery-'+j.phase+'-completed',j.id);return {id:j.id,verified:true};
 }
 default:return null;
 }
}
