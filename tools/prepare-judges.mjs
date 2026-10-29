import {cpSync,readFileSync,writeFileSync,mkdirSync,unlinkSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';import {join} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)),dist=join(root,'dist'),target=join(root,'mobile/android/app/src/main/assets/public');mkdirSync(target,{recursive:true});cpSync(dist,target,{recursive:true});
for(const name of ['admin.html','admin.js','admin.css','operations.html','operations.js'])if(existsSync(join(target,name)))unlinkSync(join(target,name));
writeFileSync(join(target,'showcase.html'),readFileSync(join(dist,'index.html')));
writeFileSync(join(target,'index.html'),readFileSync(join(dist,'judges.html'),'utf8').replaceAll('href="index.html"','href="showcase.html"'));
writeFileSync(join(target,'judges.html'),readFileSync(join(dist,'judges.html'),'utf8').replaceAll('href="index.html"','href="showcase.html"'));
console.log('Android judges entry prepared; source web index preserved.');
