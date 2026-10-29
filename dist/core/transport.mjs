// Geographic matching is straight-line proximity, not road routing or live tracking.
export function validPoint(p){return !!p&&typeof p.lat==='number'&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&typeof p.lng==='number'&&Number.isFinite(p.lng)&&Math.abs(p.lng)<=180;}
export function distanceKm(a,b){
 if(!validPoint(a)||!validPoint(b))throw Error('invalid-coordinates');
 const rad=x=>x*Math.PI/180,dlat=rad(b.lat-a.lat),dlng=rad(b.lng-a.lng);
 const h=Math.sin(dlat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dlng/2)**2;
 return 6371*2*Math.asin(Math.sqrt(Math.min(1,h)));
}
export function activeHold(h,now){return h.status==='held'&&h.expires>now;}
export function occupiedSeats(s,listingId,start,end,now){
 const rows=[...s.orders.filter(o=>o.listingId===listingId&&!['cancelled','rejected'].includes(o.status)&&!(o.status==='requested'&&o.acceptBy&&o.acceptBy<=now)),...(s.seatHolds||[]).filter(h=>h.listingId===listingId&&activeHold(h,now))];
 const events=[];
 for(const o of rows)if(o.start<end&&start<o.end)events.push([o.start<start?start:o.start,o.quantity],[o.end>end?end:o.end,-o.quantity]);
 events.sort((a,b)=>a[0].localeCompare(b[0])||a[1]-b[1]);
 let n=0,peak=0;for(const [,delta] of events){n+=delta;peak=Math.max(peak,n);}return peak;
}
export function searchTransport(s,q,clock=new Date().toISOString()){
 if(!validPoint(q.pickupPoint)||!validPoint(q.destinationPoint))throw Error('invalid-coordinates');
 if(distanceKm(q.pickupPoint,q.destinationPoint)<0.05)throw Error('same-destination');
 const now=new Date(clock).toISOString(),start=new Date(q.start).toISOString(),end=new Date(q.end).toISOString();
 if(start<now||end<=start)throw Error('invalid-period');
 if(!Number.isSafeInteger(q.quantity)||q.quantity<1||q.quantity>100)throw Error('invalid-number');
 return s.listings.filter(l=>l.kind==='darb'&&l.status==='active'&&l.route&&s.providers.some(p=>p.id===l.providerId&&p.status==='approved'&&p.documents.length&&p.documents.every(d=>d.expires>now))&&l.windows.some(w=>w.start<=start&&w.end>=end)).map(l=>({listingId:l.id,title:l.title,pickupKm:distanceKm(q.pickupPoint,l.route.pickupPoint),destinationKm:distanceKm(q.destinationPoint,l.route.destinationPoint),radiusKm:l.route.radiusKm,availableSeats:Math.max(0,l.capacity-occupiedSeats(s,l.id,start,end,now)),priceBaisa:l.priceBaisa*q.quantity})).filter(r=>r.pickupKm<=r.radiusKm&&r.destinationKm<=r.radiusKm&&r.availableSeats>=q.quantity).sort((a,b)=>(a.pickupKm+a.destinationKm)-(b.pickupKm+b.destinationKm)||a.listingId.localeCompare(b.listingId));
}
