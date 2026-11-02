import {withPriceConsent} from './fixtures/price-consent.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {JSDOM} from 'jsdom';import {execute as executeDomain} from '../dist/core/domain.mjs';import {demoState} from '../dist/core/demo.mjs';
test('Arabic forms save inspection and pending payment verification with a visible reconciliation result',async()=>{
 const dom=new JSDOM(readFileSync(new URL('../dist/workflows.html',import.meta.url),'utf8'),{url:'https://masarat.test/workflows.html'}),w=dom.window;
 for(const key of ['window','document','location','localStorage','sessionStorage','FormData','confirm'])Object.defineProperty(globalThis,key,{value:key==='confirm'?()=>true:w[key],configurable:true});Object.defineProperty(globalThis,'navigator',{value:{locks:{request:async(_,fn)=>fn()}},configurable:true});
 let s=demoState(),n=0;const run=(a,type,payload)=>{s=execute(s,a,{type,payload,key:'seed-ui-'+(++n)}).state;};
 const l=s.listings.find(l=>l.kind==='aoun');run('student','order.create',{listingId:l.id,start:new Date(Date.now()+3600000).toISOString(),end:new Date(Date.now()+7200000).toISOString(),quantity:1});run('provider','order.transition',{id:s.orders[0].id,status:'accepted'});run('student','payment.simulate',{id:s.orders[0].id,pending:true,testMode:true});w.localStorage.setItem('masarat-domain-v1',JSON.stringify(s));
 await import('../dist/workflows.mjs');const state=()=>JSON.parse(w.localStorage.getItem('masarat-domain-v1'));
 const actor=id=>{const el=w.document.querySelector('#actor');el.value=id;el.dispatchEvent(new w.Event('change'));};const tab=()=>w.document.querySelector('[data-tab="governance"]').click();const submit=async f=>{assert.ok(f);f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,15));};
 try{actor('student');tab();assert.match(w.document.querySelector('main').textContent,/الدفع قيد التحقق/);assert.equal(w.document.querySelector('form[data-command="payment.verify.simulate"]'),null);
 actor('admin');tab();let f=w.document.querySelector('form[data-command="inspection.record"]');f.elements.inspector.value='معاين الاختبار';f.elements.authority.value='جهة الاختبار';f.elements.reference.value='inspection-1';await submit(f);assert.equal(state().inspections.length,1);
 f=w.document.querySelector('form[data-command="payment.verify.simulate"]');f.elements.reference.value='payment-1';await submit(f);assert.equal(state().payments[0].status,'captured');
 f=w.document.querySelector('form[data-command="reconciliation.run"]');f.elements.source.value='اختبار واجهة';f.elements.rows.value='[]';await submit(f);assert.equal(state().reconciliations.length,1);assert.match(w.document.querySelector('main').textContent,/حركة محلية غير موجودة في الكشف/);
 actor('student');tab();assert.match(w.document.querySelector('main').textContent,/معاين الاختبار/);assert.equal(w.document.querySelector('form[data-command="inspection.record"]'),null);
 }finally{w.dispatchEvent(new w.Event('pagehide'));w.close();}
});

const execute=withPriceConsent(executeDomain);
