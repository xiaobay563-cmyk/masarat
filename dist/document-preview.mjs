import {documentForRead} from './core/document-access.mjs';
let current=null,generation=0;
export function closeDocumentPreview(){
 generation++;
 if(!current)return;
 const old=current;current=null;
 old.task?.destroy().catch(()=>{});
 if(old.url)URL.revokeObjectURL(old.url);
 old.dialog.remove();old.focus?.focus();
}
export async function openDocumentPreview({id,actorId,vault,state,notice,t=v=>v}){
 closeDocumentPreview();const token=generation;
 const meta=documentForRead(state(),actorId,id);
 const focus=document.activeElement;
 const blob=await vault.get(state(),actorId,id);
 if(token!==generation)return;
 documentForRead(state(),actorId,id);
 const dialog=document.createElement('dialog');dialog.className='document-preview';
 dialog.innerHTML='<header><h2 id="preview-title"></h2><button type="button" data-close>'+t('إغلاق المعاينة')+'</button></header><p class="muted">معاينة محلية لملف اختبار. عدد الصفحات لا يعدّل مواصفات الطلب تلقائيًا؛ راجع العدد والسعر قبل التأكيد.</p><div class="preview-pages"><button data-prev type="button">'+t('السابق')+'</button><span role="status"></span><button data-next type="button">'+t('التالي')+'</button></div><div class="preview-content"></div>';
 if(notice)dialog.querySelector('p').textContent=notice;
 dialog.setAttribute('aria-labelledby','preview-title');dialog.querySelector('h2').textContent=meta.name;
 document.body.append(dialog);current={dialog,focus};
 dialog.querySelector('[data-close]').onclick=closeDocumentPreview;
 dialog.addEventListener('cancel',e=>{e.preventDefault();closeDocumentPreview();});
 dialog.showModal();dialog.querySelector('[data-close]').focus();
 const content=dialog.querySelector('.preview-content'),nav=dialog.querySelector('.preview-pages');
 try{
  if(meta.mime!=='application/pdf'){
   nav.hidden=true;const img=document.createElement('img');img.alt=t('معاينة ')+meta.name;
   current.url=URL.createObjectURL(blob);img.src=current.url;content.append(img);return;
  }
  nav.querySelector('span').textContent=t('جارٍ تحميل الصفحات…');
  const pdfjs=await import('./vendor/pdfjs/pdf.mjs');
  if(token!==generation)return;
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdfjs/pdf.worker.mjs',import.meta.url).href;
  const data=new Uint8Array(await blob.arrayBuffer());if(token!==generation)return;
  const task=pdfjs.getDocument({data,isEvalSupported:false,stopAtErrors:true,
   cMapUrl:new URL('./vendor/pdfjs/cmaps/',import.meta.url).href,cMapPacked:true,
   standardFontDataUrl:new URL('./vendor/pdfjs/standard_fonts/',import.meta.url).href});
  current.task=task;const pdf=await task.promise;if(token!==generation)return;
  let pageNumber=1,rendering=false;
  const render=async()=>{
   if(rendering||token!==generation)return;rendering=true;
   const prev=nav.querySelector('[data-prev]'),next=nav.querySelector('[data-next]');prev.disabled=next.disabled=true;
   try{
    documentForRead(state(),actorId,id);
    const page=await pdf.getPage(pageNumber);if(token!==generation)return;
    const base=page.getViewport({scale:1});const scale=Math.min(2,1200/Math.max(base.width,base.height));
    const viewport=page.getViewport({scale});const canvas=document.createElement('canvas');
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);canvas.setAttribute('aria-label',t('صفحة ')+pageNumber+t(' من ')+pdf.numPages);
    await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
    if(token!==generation)return;content.replaceChildren(canvas);nav.querySelector('span').textContent=t('صفحة ')+pageNumber+t(' من ')+pdf.numPages;
   }finally{rendering=false;prev.disabled=pageNumber===1;next.disabled=pageNumber===pdf.numPages;}
  };
  const move=async delta=>{if(rendering)return;pageNumber+=delta;try{await render();}catch{closeDocumentPreview();}};
  nav.querySelector('[data-prev]').onclick=()=>move(-1);nav.querySelector('[data-next]').onclick=()=>move(1);
  await render();
 }catch(error){if(token===generation){closeDocumentPreview();throw error;}}
}
