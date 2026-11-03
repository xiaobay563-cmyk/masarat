export function quoteLines(lines,check,text,integer){
 check(Array.isArray(lines)&&lines.length>0&&lines.length<=20,'quote-lines-required');const ids=new Set();
 return lines.map(l=>{const code=text(l.code,40);check(!ids.has(code),'duplicate-quote-line');ids.add(code);const quantity=integer(l.quantity,1,10000),unitBaisa=integer(l.unitBaisa);check(Number.isSafeInteger(quantity*unitBaisa)&&quantity*unitBaisa<=100000000,'invalid-number');return {code,label:text(l.label,300),quantity,unitBaisa,optional:l.optional===true,totalBaisa:quantity*unitBaisa};});
}
export function quoteAttachments(s,a,o,ids,check){check(Array.isArray(ids)&&ids.length<=10,'invalid-attachments');for(const id of ids)check(s.documents.some(d=>d.id===id&&d.ownerId===a.id&&d.orderId===o.id&&d.purpose==='order'&&['approved_demo','approved'].includes(d.status)),'document-not-cleared');return [...new Set(ids)];}
