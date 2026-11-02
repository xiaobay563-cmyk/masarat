/* Routes legacy UI bookings through the same local business store; no HTTP binding. */
(async()=>{
 let ready=false;
 document.addEventListener('submit',event=>{if(!ready&&['service-form','house-form','ride-form','core-confirm'].includes(event.target.id)){event.preventDefault();event.stopImmediatePropagation();toast('محرك الحجز قيد التهيئة. حاول مجددًا بعد لحظات.');}},true);

 const {execute}=await import('./core/domain.mjs');const {bookingSummary}=await import('./core/booking-confirmation.mjs');const {breakdownHtml}=await import('./policy-panel.mjs');const {calculatePrice}=await import('./core/pricing.mjs');const {discover}=await import('./core/discovery.mjs');const {LocalStore}=await import('./core/local-store.mjs');const db=new LocalStore();let busy=false;
 const roleActor=()=>state.role==='teacher'?'teacher':state.role==='parent'?'parent':['provider','driver','owner','landlord'].includes(state.role)?state.role:'student';
 const actor=()=>roleActor();
 const current=()=>db.view(actor());
 const labels={requested:'بانتظار القبول',accepted:'مقبول',rejected:'مرفوض',in_progress:'قيد التنفيذ',completed:'مكتمل',cancelled:'ملغي'};
 const pathLabels={aoun:'عون',darb:'درب',sakani:'سكني'};
 const go=tab=>{sessionStorage.setItem('masarat-workflow-actor',actor());location.href='workflows.html?tab='+tab;};
 function list(){const v=current();return `${pageHeader('طلباتك الموحدة','سجل واحد لكل المسارات','الحجوزات الجديدة هنا وفي مركز الخدمات تستخدم البيانات المحلية نفسها.')}<button class="btn" data-core-open="orders">إدارة الطلبات والدفع والتقييم</button>${v.orders.map(o=>`<article class="order"><div class="order-main"><h3>${safe(o.title)}</h3><p>${safe(new Date(o.start).toLocaleString('ar-OM',{timeZone:'Asia/Muscat'}))} · ${pathLabels[o.kind]} · ${safe(o.id)}</p></div><span class="badge">${labels[o.status]}</span><strong>${money(o.priceBaisa/1000)} ر.ع</strong><button class="btn outline small" data-core-open="orders">متابعة</button></article>`).join('')||'<p class="notice">لا توجد طلبات لهذا الحساب بعد.</p>'}${state.orders.length?'<details class="panel"><summary>أرشيف الحجوزات القديمة قبل الإصدار 0.5</summary><p>هذه السجلات للقراءة فقط ولم تُحوّل إلى حجوزات معتمدة.</p>'+state.orders.map(o=>`<p>${safe(o.title)} · ${safe(o.date)} · ${safe(o.status)}</p>`).join('')+'</details>':''}`;}
 try{await db.initialize();}catch(e){toast('تعذر تهيئة محرك الحجز: '+e.message);return;}
 ready=true;orders=list;
 dashboard=function(){return `${pageHeader('مساحة العمل','إدارة خدماتك وطلباتك','متابعة العمليات المحلية من مصدر موحد.')}<section class="panel"><h3>اختر مساحة العمل</h3><div class="filters"><button class="btn" data-core-open="orders">الطلبات والرحلات</button><button class="btn outline" data-core-open="provider">الخدمات والموارد</button><button class="btn outline" data-core-open="subscriptions">الاشتراكات</button><button class="btn outline" data-core-open="documents">المستندات</button></div></section>`;};
 messages=()=>`${pageHeader('التواصل','رسائل مرتبطة بالطلب','لا توجد رسائل خارجية في التجربة.')}<section class="panel"><button class="btn" data-core-open="orders">فتح رسائل طلباتي</button></section>`;
 actions.notifications=()=>go('account');actions.privacy=()=>go('account');actions['confirm-approve']=()=>go('family');actions['approve-dependent']=()=>go('family');
 actions['confirm-reset']=async()=>{try{const {LocalDocumentVault}=await import('./core/documents.mjs');await new LocalDocumentVault().clear();await db.reset();for(const k of Object.keys(localStorage))if(k.startsWith('masarat-')&&k!=='masarat-domain-v1')localStorage.removeItem(k);state.orders=[];state.favorites=[];state.role='student';state.city='مسقط';closeModal();route('home');toast('حُذفت بيانات التجربة وأعيد ضبط السجل الموحد');}catch(e){toast('تعذر إكمال إعادة الضبط: '+e.message);}};
 let draft=null;
 const parseTime=value=>{let h=Number(String(value).slice(0,2));if(String(value).includes('مساء')&&h<12)h+=12;return String(h).padStart(2,'0')+':00';};
 const period=(day,time)=>{const d=new Date(day+'T'+time+':00+04:00');if(!Number.isFinite(+d))throw Error('invalid-date');return {start:d.toISOString(),end:new Date(+d+3600000).toISOString()};};
 function bookingForm(e){const form=e.target;if(form.id==='search-form'){e.preventDefault();e.stopImmediatePropagation();sessionStorage.setItem('masarat-workflow-actor',actor());location.href='workflows.html?tab=discovery&q='+encodeURIComponent(new FormData(form).get('q')||'');return;}if(!['service-form','house-form','ride-form','core-confirm'].includes(form.id))return;
 e.preventDefault();e.stopImmediatePropagation();if(busy)return;
 if(form.id==='core-confirm'){submit();return;}
 try{
 const fd=new FormData(form),v=current();let catalogKey,payload,subscription=false;
 if(form.id==='service-form'){catalogKey=form.dataset.id;payload={...period(fd.get('date'),parseTime(fd.get('time'))),quantity:catalogKey==='print'?Number(fd.get('copies')):1,note:[fd.get('option'),fd.get('note')].filter(Boolean).join(' · ')};}
 if(form.id==='house-form'){catalogKey='visit-'+form.dataset.id;payload={...period(fd.get('date'),parseTime(fd.get('time'))),quantity:1};}
 if(form.id==='ride-form'){
  catalogKey='ride-'+state.vehicle;const a=$('#pickup'),b=$('#destination');if(a.value===b.value)throw Error('same-destination');
  payload={...(state.ride==='now'?{start:new Date(Date.now()+60000).toISOString(),end:new Date(Date.now()+3660000).toISOString()}:period($('#ride-date').value,$('#ride-time').value)),quantity:1,pickup:a.selectedOptions[0].text,destination:b.selectedOptions[0].text,pickupPoint:{lat:locations[a.value][0],lng:locations[a.value][1]},destinationPoint:{lat:locations[b.value][0],lng:locations[b.value][1]}};
  if(state.ride==='subscription'){subscription=true;const allowed=[[0,1,2,3,4],[0,2,4],[1,3]][$('#ride-days').selectedIndex];const first=Date.parse(payload.start);payload.periods=[];for(let i=0;i<28;i++){const t=first+i*86400000;if(allowed.includes(new Date(t+4*3600000).getUTCDay()))payload.periods.push({start:new Date(t).toISOString(),end:new Date(t+3600000).toISOString()});}}
 }
 const listing=v.listings.find(l=>l.catalogKey===catalogKey&&l.status==='active');if(!listing)throw Error('listing-unavailable');payload.listingId=listing.id;
 if(subscription)payload.expectedUnitPriceBaisa=listing.priceBaisa;else payload.expectedPriceBaisa=calculatePrice(listing,payload);
 const commandType=subscription?'subscription.create':'order.create',before=db.load(),preview=execute(before,actor(),{type:commandType,payload,key:'bridge-preview'}),summary=bookingSummary(before,preview.state,actor());
 draft={type:'booking.confirm',payload:{commandType,payload,confirmed:true,fingerprint:JSON.stringify(summary)},actor:actor(),revision:v.revision,key:crypto.randomUUID()};
 const total=summary.reduce((n,o)=>n+o.breakdown.totalBaisa,0);
 modal('راجع الطلب',`<h3>${safe(listing.title)}</h3><p>عدد الطلبات: ${summary.length} · الإجمالي ${money(total/1000)} ر.ع</p>${summary.map(o=>`<section><p>${safe(new Date(o.start).toLocaleString('ar-OM',{timeZone:'Asia/Muscat'}))}</p>${breakdownHtml(o)}</section>`).join('')}<p>يُحفظ الطلب في سجل موحد، ويحتاج قبول المزود. لا دفع أو تنفيذ فعلي.</p><form id="core-confirm"><label class="checkline"><input type="checkbox" required> أوافق على الأسعار والتأمينات وشروط الإلغاء المعروضة.</label><button class="btn full">تأكيد الطلب</button></form>`);
 }catch(error){showError(error);}}
 function showError(e){const messages={'capacity-exceeded':'هذا الموعد مكتمل السعة؛ اختر وقتًا آخر.','revision-conflict':'تغيرت البيانات؛ راجع الطلب وأعد التأكيد.','customer-required':'اختر حساب طالب أو معلم أو ولي أمر للحجز.','same-destination':'اختر وجهة مختلفة.','invalid-period':'الموعد غير صالح أو مضى؛ اختر موعدًا مستقبليًا.','listing-unavailable':'الخدمة غير متاحة للحجز الآن.'};toast(messages[e.message]||'تعذر إنشاء الطلب: '+e.message);}
 async function submit(){if(!draft)return;busy=true;const b=$('#core-confirm button');if(b)b.disabled=true;try{const r=await db.command(draft.actor,{type:draft.type,payload:draft.payload,key:draft.key},draft.revision);closeModal();route('orders');toast('حُفظ الطلب في السجل الموحد · '+r.id);draft=null;}catch(e){showError(e);if(b)b.disabled=false;}finally{busy=false;}}
 document.addEventListener('submit',bookingForm,true);
 document.addEventListener('click',e=>{const b=e.target.closest('[data-core-open]');if(b){e.preventDefault();e.stopImmediatePropagation();go(b.dataset.coreOpen);}},true);
 function syncBookability(){const v=current();if(v.orders.some(o=>o.driverId===actor()&&o.status==='in_progress'&&o.driverSafety?.driverId===actor()&&o.driverSafety.state==='driving')){go('driving');return;}const visible=discover(db.load()).listings;document.querySelectorAll('[data-service],[data-house]').forEach(b=>{const key=b.dataset.service||'visit-'+b.dataset.house;const available=visible.some(l=>l.catalogKey===key);b.disabled=!available;b.setAttribute('aria-disabled',String(!available));if(!available)b.title='غير متاح للحجز حاليًا؛ استخدم البحث والتغطية';});}
 new MutationObserver(syncBookability).observe(document.getElementById('app'),{childList:true,subtree:true});
 const previousHousing=sakani;sakani=()=>previousHousing()+`<section class="panel"><button class="btn" data-core-open="comparison">مقارنة التكاليف المعتمدة ومدة الإقامة</button></section>`;const renderBeforeCore=render;render=function(){renderBeforeCore();syncBookability();document.querySelectorAll('a[href="workflows.html"]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();go('catalog');}));};
 window.addEventListener('storage',e=>{if(e.key==='masarat-domain-v1')render();});render();
})();
