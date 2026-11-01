import {publicationFields} from '../../dist/core/publication.mjs';
export const samplePublication=code=>({serviceCode:code,fields:Object.fromEntries(publicationFields(code).map(([k,label])=>[k,'اختبار توضيحي: '+label]))});
