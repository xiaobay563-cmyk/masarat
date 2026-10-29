import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve,sep} from 'node:path';
const root=process.cwd();
const assets=JSON.parse(readFileSync('tools/binary-assets.json','utf8'));
for(const [name,value] of Object.entries(assets)){
 const target=resolve(root,name);
 if(!target.startsWith(root+sep))throw Error('Invalid asset path');
 const bytes=Buffer.from(value,'base64');
 mkdirSync(dirname(target),{recursive:true});writeFileSync(target,bytes);
}
console.log('Restored binary assets:',Object.keys(assets).length);
