import test from 'node:test';
import assert from 'node:assert/strict';
import {DomainStore} from '../server/domain-store.mjs';
import {BusinessAPI} from '../server/business-api.mjs';
import {emptyState,view} from '../dist/core/domain.mjs';

const T='2026-11-04T00:00:00.000Z';
test('actor index is detached from callers and refreshed after committed role changes',()=>{
 const store=new DomainStore(':memory:');
 try{
  store.enrollIdentity({id:'u',name:'User',role:'student'});
  const actor=store.actor('u');actor.role='admin';actor.roles.push('admin');
  assert.equal(store.actor('u').role,'student');assert.deepEqual(store.actor('u').roles,['student']);
  const state=store.snapshot();state.users[0].role='admin';state.revision++;
  store.db.prepare('UPDATE domain_state SET revision=?,body=? WHERE id=1').run(state.revision,JSON.stringify(state));
  assert.throws(()=>new BusinessAPI(store).context({id:'u',role:'student'},false),/mfa-required/);
 }finally{store.close();}
});
test('rate limit expires per account even between cleanup sweeps and rejects excess requests',()=>{
 let now=0;const store=new DomainStore(':memory:'),api=new BusinessAPI(store,{clock:()=>now,limit:2});
 const a={id:'a',name:'A',role:'student'},b={id:'b',name:'B',role:'student'};
 try{
  api.context(a,false);now=1000;api.context(b,false);api.context(b,false);
  assert.throws(()=>api.context(b,false),/rate-limited/);
  now=60000;api.context(a,false);assert.equal(api.buckets.has('b'),true);
  now=61000;api.context(b,false);assert.equal(api.buckets.get('b').count,1);
  now=120000;api.context(a,false);assert.equal(api.buckets.has('b'),true);
  now=180000;api.context(a,false);assert.equal(api.buckets.has('b'),false);
 }finally{store.close();}
});
test('copy-on-write projection expires viewing requests and hydrates legacy invoices without changing cached orders',()=>{
 const s=emptyState();s.users.push({id:'u',name:'U',role:'student',adult:true});
 s.orders.push({id:'expired',customerId:'u',status:'requested',acceptBy:T,priceBaisa:1000},{id:'legacy',customerId:'u',status:'completed',priceBaisa:1050,pricingSnapshot:{other:'preserved'}});
 s.invoices=[{id:'invoice',orderId:'legacy',totalBaisa:1050,taxBps:500}];
 const before=structuredClone(s),freeze=o=>{if(o&&typeof o==='object'){Object.freeze(o);Object.values(o).forEach(freeze);}};freeze(s);
 const shared=view(s,'u',T,{sharedSnapshot:true}),regular=view(s,'u',T);
 assert.deepEqual(shared,regular);assert.equal(shared.orders[0].expired,true);assert.equal(shared.orders[1].pricingSnapshot.disclosure.taxBps,500);
 shared.orders[1].pricingSnapshot.other='changed';assert.deepEqual(s,before);
 const earlier=view(s,'u','2026-11-03T23:59:59.000Z',{sharedSnapshot:true});assert.equal(earlier.orders[0].status,'requested');
});
