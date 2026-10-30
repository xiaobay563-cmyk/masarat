import {cpSync,mkdirSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';import {join} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)),target=join(root,'mobile/android/app/src/main/assets/public');
mkdirSync(target,{recursive:true});cpSync(join(root,'dist'),target,{recursive:true});
// Preserve the normal app index; old presentation-only screens are not shipped.
for(const name of ['judges.html','judges.mjs','judges.css','core/judges-demo.mjs','showcase.html','trip-demo.html','trip-demo.mjs','admin.html','admin.js','admin.css','operations.html','operations.js'])rmSync(join(target,name),{force:true});
console.log('Normal Masarat entry prepared; local operation is labelled in the app.');
