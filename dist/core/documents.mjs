import {documentForRead} from './document-access.mjs';
export const MAX_DOCUMENT_BYTES=5*1024*1024;
export async function inspectFile(file){
 if(!file||!Number.isSafeInteger(file.size)||file.size<1||file.size>MAX_DOCUMENT_BYTES)throw Error('document-size');
 const name=String(file.name||'').split(/[\\/]/).at(-1);if(!name||name.length>120)throw Error('document-name');
 const bytes=new Uint8Array(await file.arrayBuffer());if(bytes.length!==file.size)throw Error('document-size');
 const pdf=bytes.length>=5&&new TextDecoder().decode(bytes.slice(0,5))==='%PDF-';
 const png=bytes.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n);
 const jpeg=bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 const mime=pdf?'application/pdf':png?'image/png':jpeg?'image/jpeg':null;
 const ext=name.split('.').at(-1).toLowerCase();if(!mime||!({pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg'}[ext]===mime))throw Error('document-type');
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
 return {name,size:file.size,mime,sha256};
}
function open(){return new Promise((resolve,reject)=>{const request=indexedDB.open('masarat-document-vault',1);request.onupgradeneeded=()=>request.result.createObjectStore('blobs',{keyPath:'key'});request.onerror=()=>reject(request.error);request.onsuccess=()=>resolve(request.result);});}
export class LocalDocumentVault{
 async get(state,actorId,documentId){const metadata=documentForRead(state,actorId,documentId),db=await open();let record;
 try{record=await new Promise((resolve,reject)=>{const t=db.transaction('blobs','readonly'),q=t.objectStore('blobs').get(metadata.blobKey);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});}finally{db.close();}
 if(!record||record.ownerId!==metadata.ownerId||record.sha256!==metadata.sha256)throw Error('document-unavailable');
 const bytes=new Uint8Array(await record.blob.arrayBuffer());const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
 if(digest!==metadata.sha256||bytes.length!==metadata.size)throw Error('document-integrity');
 return new Blob([bytes],{type:metadata.mime});
 }

 async put(ownerId,file){const metadata=await inspectFile(file),key=crypto.randomUUID(),db=await open();try{await new Promise((resolve,reject)=>{const t=db.transaction('blobs','readwrite');t.objectStore('blobs').put({key,ownerId,blob:file,sha256:metadata.sha256});t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});return {blobKey:key,...metadata};}finally{db.close();}}
 async remove(key,ownerId){const db=await open();try{await new Promise((resolve,reject)=>{const t=db.transaction('blobs','readwrite'),store=t.objectStore('blobs'),r=store.get(key);r.onsuccess=()=>{if(r.result&&r.result.ownerId!==ownerId){t.abort();return;}store.delete(key);};t.oncomplete=resolve;t.onabort=()=>reject(Error('owner-required'));t.onerror=()=>reject(t.error);});}finally{db.close();}}
 async clear(){const db=await open();try{await new Promise((resolve,reject)=>{const t=db.transaction('blobs','readwrite');t.objectStore('blobs').clear();t.oncomplete=resolve;t.onerror=()=>reject(t.error);});}finally{db.close();}}
}
