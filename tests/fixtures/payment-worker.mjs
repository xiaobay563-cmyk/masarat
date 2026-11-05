import {parentPort,workerData} from 'node:worker_threads';
import {DomainStore} from '../../server/domain-store.mjs';
import {PaymentService} from '../../server/payment-service.mjs';
const store=new DomainStore(workerData.file),service=new PaymentService(store,{...workerData.config,clock:()=>workerData.now});
parentPort.once('message',()=>{try{const result=workerData.mode==='intent'?service.createIntent('student',workerData.input):service.receive({...workerData.input,body:Buffer.from(workerData.input.body)});parentPort.postMessage({result});}catch(e){parentPort.postMessage({error:e.message});}finally{store.close();parentPort.close();}});parentPort.postMessage({ready:true});
