import catalog from './server-translations.mjs';
const reverse = new Map(Object.entries(catalog).map(([ar,en])=>[en,ar]));
export function createLocale(doc=document) {
  const win=doc.defaultView; let language='ar';
  try { if(win.localStorage.getItem('masarat-language')==='en') language='en'; } catch {}
  const original=new WeakMap();
  const translatePart=part=>{const key=part.trim(),source=reverse.get(key)||key,value=language==='en'?(catalog[source]||source):source;return part.replace(key,value);};
  // Called only on developer-owned string literals, before user content is interpolated.
  const t=value=>String(value).split(/(<[^>]*>)/g).map((part,i)=>i%2?part:translatePart(part)).join('');
  const date=value=>{const d=new Date(value);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat(language==='en'?'en-GB':'ar-OM',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Muscat'}).format(d):'';};
  function staticCopy(){
    doc.documentElement.lang=language;doc.documentElement.dir=language==='ar'?'rtl':'ltr';
    for(const el of doc.querySelectorAll('[data-i18n]')) {if(!original.has(el))original.set(el,el.textContent);el.textContent=t(original.get(el));}
  }
  function mount(render,{isBusy=()=>false}={}){
    staticCopy();const label=doc.createElement('label');label.className='language-choice';
    const caption=doc.createElement('span');caption.textContent='اللغة / Language';
    const select=doc.createElement('select');select.setAttribute('aria-label','اللغة / Language');select.name='interfaceLanguage';
    for(const [value,text] of [['ar','العربية'],['en','English']]){const option=doc.createElement('option');option.value=value;option.textContent=text;select.append(option);}select.value=language;label.append(caption,select);doc.querySelector('header')?.append(label);
    select.addEventListener('change',()=>{
      if(isBusy()){select.value=language;return;}
      // Preserve unsent form input in memory only, never in storage or URLs.
      const inputs=[...doc.querySelectorAll('main input,main select,main textarea')].map(n=>({name:n.name,type:n.type,value:n.value,checked:n.checked,start:n.selectionStart,end:n.selectionEnd,node:n,focused:n===doc.activeElement}));
      // File selections cannot be reconstructed. Keep the original input node.
      language=select.value==='en'?'en':'ar';try{win.localStorage.setItem('masarat-language',language);}catch{}
      staticCopy();render();
      [...doc.querySelectorAll('main input,main select,main textarea')].forEach((n,i)=>{const old=inputs[i];if(!old||old.name!==n.name||old.type!==n.type)return;if(n.type==='file'){n.replaceWith(old.node);return;}n.value=old.value;n.checked=old.checked;if(old.focused){n.focus();if(old.start!==null)try{n.setSelectionRange(old.start,old.end);}catch{}}});
      for(const id of ['message','status','server-status']){const n=doc.getElementById(id);if(n)n.textContent=t(n.textContent);}
    });
    return select;
  }
  return {t,date,mount,get language(){return language;}};
}
