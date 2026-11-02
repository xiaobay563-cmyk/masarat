import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';
// Install jsdom in the project or set MASARAT_JSDOM to a resolved jsdom package path.
const require=createRequire(import.meta.url);let JSDOM;try{({JSDOM}=require(process.env.MASARAT_JSDOM||'jsdom'));}catch{}
test('offline workflow UI renders all roles and submits booking with escaped values',{skip:!JSDOM},async()=>{
 const html=readFileSync(new URL('../dist/workflows.html',import.meta.url),'utf8'),dom=new JSDOM(html,{url:'https://masarat.test/workflows.html'}),w=dom.window;
 for(const key of ['window','document','location','localStorage','sessionStorage','FormData','confirm'])Object.defineProperty(globalThis,key,{value:key==='confirm'?()=>true:w[key],configurable:true});
 Object.defineProperty(globalThis,'navigator',{value:{locks:{request:async(_,fn)=>fn()}},configurable:true});
 await import('../dist/workflows.mjs');
 assert.match(w.document.querySelector('main').textContent,/طباعة وتجليد/);
 const form=w.document.querySelector('form[data-command="order.create"]');
 form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));assert.ok(w.document.querySelector('[data-booking-accept]'));w.document.querySelector('[data-booking-accept]').click();await new Promise(r=>setTimeout(r,10));
 let state=JSON.parse(w.localStorage.getItem('masarat-domain-v1'));assert.equal(state.orders.length,1);assert.equal(state.orders[0].status,'requested');
 const selector=w.document.querySelector('#actor');for(const actor of ['provider','owner','driver','landlord','parent','admin','child']){selector.value=actor;selector.dispatchEvent(new w.Event('change'));for(const button of [...w.document.querySelectorAll('[data-tab]')]){button.click();assert.ok(w.document.querySelector('main').textContent.length>10);}}
 // Dates entered through datetime-local are converted to valid ISO instants.
 assert.ok(Number.isFinite(Date.parse(state.orders[0].start)));
 // Create an assigned housing booking, then exercise the contract forms through DOM events.
 const {execute}=await import('../dist/core/domain.mjs');
 let housing=JSON.parse(w.localStorage.getItem('masarat-domain-v1')),n=0;
 const run=(who,type,payload)=>{const r=execute(housing,who,{type,payload,key:'ui-contract-'+(++n)});housing=r.state;return r.result.id;};
 const orderId=run('student','order.create',{listingId:housing.listings.find(l=>l.kind==='sakani'&&l.purpose!=='visit').id,start:new Date(Date.now()+86400000).toISOString(),end:new Date(Date.now()+172800000).toISOString(),quantity:1});
 run('landlord','order.transition',{id:orderId,status:'accepted'});
 const room=run('landlord','resource.save',{type:'room',label:'UI room',capacity:1,expires:new Date(Date.now()+259200000).toISOString(),status:'available'});
 run('landlord','housing.assign',{id:orderId,resourceId:room});
 w.localStorage.setItem('masarat-domain-v1',JSON.stringify(housing));
 selector.value='landlord';selector.dispatchEvent(new w.Event('change'));w.document.querySelector('[data-tab="contracts"]').click();
 let cf=w.document.querySelector('[data-command="contract.create"]');assert.ok(cf);
 cf.querySelector('[name="terms"]').value='<img src=x onerror=alert(1)> شروط الاختبار';cf.querySelector('[name="depositBaisa"]').value='10000';
 cf.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,10));
 assert.equal(w.document.querySelectorAll('main img').length,0);
 selector.value='student';selector.dispatchEvent(new w.Event('change'));
 cf=w.document.querySelector('[data-command="contract.decide"]');cf.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,10));
 cf=w.document.querySelector('[data-command="deposit.simulate"]');assert.ok(cf);cf.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,10));
 assert.equal(JSON.parse(w.localStorage.getItem('masarat-domain-v1')).contracts[0].deposit.status,'held');
 w.close();
});
