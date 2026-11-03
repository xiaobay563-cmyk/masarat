export function inventoryConfirmed(order,phase){
 const report=order.inventoryReports?.[phase];
 if(report)return report.status==='agreed'&&report.confirmations[order.customerId]&&report.confirmations[order.providerId];
 return order.inventory?.[phase]?.[order.customerId]?.confirmed&&order.inventory?.[phase]?.[order.providerId]?.confirmed;
}
export function inventoryCommand(c){const {s,a,p,now,id,check,text,integer,enumOf,get,emit}=c;
 if(!['inventory.propose','inventory.confirm','inventory.reject'].includes(c.type))return null;
 const o=get(s,'orders',p.orderId);check(o.kind==='sakani'&&o.purpose!=='visit','housing-required');
 check([o.customerId,o.providerId].includes(a.id),'not-participant');
 const phase=enumOf(p.phase,['arrival','departure']);check(o.status===(phase==='arrival'?'accepted':'in_progress'),'invalid-transition');
 o.inventoryReports??={};const old=o.inventoryReports[phase];
 if(c.type==='inventory.propose'){
  check(!old||old.status!=='agreed','inventory-locked');
  check((p.expectedVersion??0)===(old?.version||0),'inventory-version-conflict');
  check(Array.isArray(p.items)&&p.items.length>=1&&p.items.length<=30,'invalid-inventory');
  const labels=new Set();const items=p.items.map((item,i)=>{
   const label=text(item.label,100);check(!labels.has(label),'duplicate-inventory-item');labels.add(label);
   const photoIds=item.photoIds||[];check(Array.isArray(photoIds)&&photoIds.length<=5&&new Set(photoIds).size===photoIds.length,'invalid-photos');
   for(const photoId of photoIds)check(s.documents.some(d=>d.id===photoId&&d.ownerId===a.id&&d.orderId===o.id&&d.purpose==='order'&&['image/png','image/jpeg'].includes(d.mime)&&['approved_demo','approved'].includes(d.status)),'document-not-cleared');
   return {key:String(i+1),label,quantity:integer(item.quantity,1,1000),condition:enumOf(item.condition,['good','worn','damaged','missing']),note:text(item.note||'لا ملاحظات',500),photoIds:[...photoIds]};
  });
  o.inventoryReportHistory??=[];if(old)o.inventoryReportHistory.push(structuredClone(old));
  const report={id:id('inventory'),phase,version:(old?.version||0)+1,items,status:'pending',proposedBy:a.id,created:now,confirmations:{}};
  o.inventoryReports[phase]=report;emit(a.id===o.customerId?o.providerId:o.customerId,'inventory-proposed',o.id);return {id:report.id};
 }
 check(old&&old.status==='pending','invalid-transition');check(p.expectedVersion===old.version,'inventory-version-conflict');
 if(c.type==='inventory.reject'){old.status='rejected';old.rejection={by:a.id,reason:text(p.reason,1000),at:now};emit(a.id===o.customerId?o.providerId:o.customerId,'inventory-rejected',o.id);return {id:old.id};}
 check(p.confirmed===true,'confirmation-required');check(!old.confirmations[a.id],'already-confirmed');
 old.confirmations[a.id]={at:now,version:old.version};if(old.confirmations[o.customerId]&&old.confirmations[o.providerId])old.status='agreed';
 emit(a.id===o.customerId?o.providerId:o.customerId,'inventory-confirmed',o.id);return {id:old.id};
}
