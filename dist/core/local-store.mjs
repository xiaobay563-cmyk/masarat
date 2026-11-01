import {execute,view} from './domain.mjs';
import {upgradeDemo} from './demo-catalog.mjs';
import {demoState} from './demo.mjs';
const KEY='masarat-domain-v1';
export class LocalStore {
 async initialize(){if(!navigator.locks?.request)throw Error('locks-unavailable');return navigator.locks.request(KEY,()=>{const current=this.load();const upgraded=upgradeDemo(current);if(current.demoCatalogVersion!==upgraded.demoCatalogVersion)localStorage.setItem(KEY,JSON.stringify(upgraded));return upgraded;});}
 load(){const raw=localStorage.getItem(KEY);if(!raw){const s=demoState();localStorage.setItem(KEY,JSON.stringify(s));return s;}const s=JSON.parse(raw);if(s.schema!==1||s.mode!=='demo')throw Error('schema-mismatch');return s;}
 view(actor){return view(this.load(),actor);}
 async command(actor,command,revision){
  if(!navigator.locks?.request)throw Error('locks-unavailable');
  return navigator.locks.request(KEY,()=>{const s=this.load();if(s.revision!==revision&&!s.idempotency.some(i=>i.actorId===actor&&i.key===command.key))throw Error('revision-conflict');const out=execute(s,actor,command);localStorage.setItem(KEY,JSON.stringify(out.state));return out.result;});
 }
 async reset(){if(!navigator.locks?.request)throw Error('locks-unavailable');return navigator.locks.request(KEY,()=>{localStorage.setItem(KEY,JSON.stringify(upgradeDemo(demoState())));});}
}
