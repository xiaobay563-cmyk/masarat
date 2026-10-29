import {readdirSync,readFileSync} from 'node:fs';import {join} from 'node:path';import {spawnSync} from 'node:child_process';
const root=new URL('../',import.meta.url).pathname;let checked=0;
function walk(dir){for(const e of readdirSync(dir,{withFileTypes:true})){if(['node_modules','runtime','.git','build','.gradle'].includes(e.name))continue;const path=join(dir,e.name);if(e.isDirectory())walk(path);else if(e.name.endsWith('.mjs')){const result=spawnSync(process.execPath,['--check',path],{encoding:'utf8'});if(result.status!==0)throw Error(result.stderr);checked++;}else if(e.name.endsWith('.json')){JSON.parse(readFileSync(path,'utf8'));checked++;}}}
walk(root);console.log('Syntax and JSON files validated:',checked);
