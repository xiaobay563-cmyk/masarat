import test from 'node:test';
import assert from 'node:assert/strict';
import {execute,view} from '../dist/core/domain.mjs';
import {demoState} from '../dist/core/demo.mjs';
import {searchTransport,distanceKm,occupiedSeats} from '../dist/core/transport.mjs';
const T='2026-10-30T08:00:00.000Z',S='2026-10-30T09:00:00.000Z',E='2026-10-30T10:00:00.000Z';
const pickupPoint={lat:23.588,lng:58.411},destinationPoint={lat:23.615,lng:58.48};
function fixture(){let s=demoState(T),n=0;const listingId=s.listings.find(l=>l.kind==='darb').id;return {get s(){return s;},set s(x){s=x;},listingId,run(a,type,payload,clock=T,key='transport-'+(++n)){let r=execute(s,a,{type,payload,key},clock);s=r.state;return r.result;},payload(extra={}){return {listingId,start:S,end:E,quantity:1,pickup:'انطلاق',destination:'وصول',pickupPoint,destinationPoint,expectedPriceBaisa:1500,...extra};},route(){this.run('owner','route.save',{id:listingId,pickupPoint,destinationPoint,radiusKm:2});this.run('admin','listing.review',{id:listingId,decision:'active',reason:'checked'});}};}
const reject=(fn,code)=>assert.throws(fn,e=>e.message===code);
test('geographic matching requires both endpoints, approved route, capacity and valid time',()=>{
 const f=fixture();f.route();const q=f.payload();
 assert.equal(searchTransport(f.s,q,T).length,1);
 assert.equal(searchTransport(f.s,{...q,destinationPoint:{lat:24,lng:58}},T).length,0);
 assert.equal(searchTransport(f.s,{...q,pickupPoint:destinationPoint,destinationPoint:pickupPoint},T).length,0);
 reject(()=>searchTransport(f.s,{...q,pickupPoint:{lat:NaN,lng:58}},T),'invalid-coordinates');
 reject(()=>searchTransport(f.s,{...q,quantity:0},T),'invalid-number');
 assert.ok(distanceKm(pickupPoint,destinationPoint)>6);
 f.run('admin','provider.review',{id:'owner',decision:'suspended',reason:'x'});
 assert.equal(searchTransport(f.s,q,T).length,0);
});
test('last seats cannot be double booked by holds or ordinary orders and expiry releases them',()=>{
 const f=fixture(),p=f.payload({quantity:4,expectedPriceBaisa:6000}),h=f.run('student','seat.hold',p);
 assert.equal(f.s.orders.length,0);
 reject(()=>f.run('teacher','seat.hold',f.payload()),'capacity-exceeded');
 reject(()=>f.run('teacher','order.create',f.payload()),'capacity-exceeded');
 assert.equal(occupiedSeats(f.s,f.listingId,S,E,T),4);
 reject(()=>f.run('student','seat.confirm',{id:h.id},'2026-10-30T08:05:00.000Z'),'hold-expired');
 assert.equal(view(f.s,'student','2026-10-30T08:05:00.000Z').seatHolds[0].status,'expired');
 assert.ok(f.run('teacher','seat.hold',p,'2026-10-30T08:05:00.000Z').id);
});
test('confirm consumes hold atomically once and preserves other holds',()=>{
 const f=fixture();f.route();
 const h=f.run('student','seat.hold',f.payload({quantity:3,expectedPriceBaisa:4500}));
 const other=f.run('teacher','seat.hold',f.payload());
 reject(()=>f.run('teacher','seat.confirm',{id:h.id}),'owner-required');
 const result=f.run('student','seat.confirm',{id:h.id},T,'same-confirm');
 assert.equal(f.run('student','seat.confirm',{id:h.id},T,'same-confirm').id,result.id);
 assert.equal(f.s.orders.length,1);assert.equal(f.s.orders[0].quantity,3);
 assert.equal(f.s.seatHolds.find(x=>x.id===h.id).status,'confirmed');
 assert.equal(f.s.seatHolds.find(x=>x.id===other.id).status,'held');
 assert.equal(occupiedSeats(f.s,f.listingId,S,E,T),4);
 reject(()=>f.run('student','seat.confirm',{id:h.id}),'hold-expired');
});
test('release is owner-only and holds are private',()=>{
 const f=fixture(),h=f.run('student','seat.hold',f.payload());
 assert.equal(view(f.s,'teacher',T).seatHolds.length,0);
 assert.equal(view(f.s,'owner',T).seatHolds.length,0);
 reject(()=>f.run('teacher','seat.release',{id:h.id}),'owner-required');
 f.run('student','seat.release',{id:h.id});assert.equal(occupiedSeats(f.s,f.listingId,S,E,T),0);
});
test('route edits need reapproval, reject invalid coordinates and cannot move held capacity',()=>{
 const f=fixture();reject(()=>f.run('student','route.save',{id:f.listingId,pickupPoint,destinationPoint,radiusKm:2}),'owner-required');
 reject(()=>f.run('owner','route.save',{id:f.listingId,pickupPoint:{lat:91,lng:58},destinationPoint,radiusKm:2}),'invalid-coordinates');
 f.route();f.run('student','seat.hold',f.payload());
 reject(()=>f.run('owner','route.save',{id:f.listingId,pickupPoint,destinationPoint,radiusKm:4}),'listing-has-active-orders');
});
test('confirmation rechecks provider eligibility and rolls back a failed attempt',()=>{
 const f=fixture(),h=f.run('student','seat.hold',f.payload());
 f.run('admin','provider.review',{id:'owner',decision:'suspended',reason:'x'});
 const before=JSON.stringify(f.s);
 reject(()=>f.run('student','seat.confirm',{id:h.id}),'listing-unavailable');
 assert.equal(JSON.stringify(f.s),before);
});
test('guardian approval is required before hold and rechecked before confirmation',()=>{
 const f=fixture();const rel=f.run('parent','relationship.request',{childId:'child',evidence:'demo'}).id;
 f.run('admin','relationship.review',{id:rel,decision:'verified',reason:'demo'});
 reject(()=>f.run('parent','seat.hold',f.payload({beneficiaryId:'child'})),'guardian-consent-required');
 const h=f.run('parent','seat.hold',f.payload({beneficiaryId:'child',guardianConsent:true}));
 f.run('admin','relationship.review',{id:rel,decision:'revoked',reason:'demo'});
 reject(()=>f.run('parent','seat.confirm',{id:h.id}),'guardian-consent-required');
});
test('holds expire at departure and geographic constraints also guard direct booking',()=>{
 const f=fixture();f.route();
 reject(()=>f.run('student','order.create',f.payload({destinationPoint:{lat:20,lng:58}})),'outside-route');
 const h=f.run('student','seat.hold',f.payload({start:'2026-10-30T08:02:00.000Z'}));
 assert.equal(h.expires,'2026-10-30T08:02:00.000Z');
 reject(()=>f.run('student','seat.confirm',{id:h.id},h.expires),'hold-expired');
});
test('peak capacity treats adjacent intervals separately and uses active holds',()=>{
 const f=fixture();f.run('student','seat.hold',f.payload({quantity:4,expectedPriceBaisa:6000}));
 f.run('teacher','seat.hold',f.payload({start:E,end:'2026-10-30T11:00:00.000Z',quantity:4,expectedPriceBaisa:6000}));
 assert.equal(occupiedSeats(f.s,f.listingId,S,'2026-10-30T11:00:00.000Z',T),4);
});
test('geographic subscriptions and repeat preserve endpoints; reschedule respects holds',()=>{
 const f=fixture();f.route();const p=f.payload();
 const sub=f.run('student','subscription.create',{...p,periods:[{start:S,end:E}],expectedUnitPriceBaisa:1500});
 assert.deepEqual(f.s.subscriptions[0].pickupPoint,pickupPoint);
 assert.ok(f.run('student','subscription.renew',{id:sub.id,expectedUnitPriceBaisa:1500,periods:[{start:E,end:'2026-10-30T11:00:00.000Z'}]}));
 const first=f.s.orders[0];assert.deepEqual(first.pickupPoint,pickupPoint);
 assert.ok(f.run('student','order.repeat',{id:first.id,periods:[{start:'2026-10-30T11:00:00.000Z',end:'2026-10-30T12:00:00.000Z'}]}));
 f.run('teacher','seat.hold',f.payload({quantity:4,expectedPriceBaisa:6000,start:'2026-10-30T12:00:00.000Z',end:'2026-10-30T13:00:00.000Z'}));
 reject(()=>f.run('student','order.reschedule',{id:first.id,start:'2026-10-30T12:00:00.000Z',end:'2026-10-30T13:00:00.000Z'}),'capacity-exceeded');
});
test('waitlist booking respects geographic points and temporary seats',()=>{
 const f=fixture();f.route();const w=f.run('teacher','waitlist.join',f.payload());
 f.run('student','seat.hold',f.payload({quantity:4,expectedPriceBaisa:6000}));
 reject(()=>f.run('teacher','waitlist.book',{id:w.id,expectedPriceBaisa:1500}),'capacity-exceeded');
 assert.ok(f.run('teacher','waitlist.book',{id:w.id,expectedPriceBaisa:1500},'2026-10-30T08:05:00.000Z'));
});
