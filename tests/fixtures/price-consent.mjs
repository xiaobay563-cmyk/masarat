import {checkoutFingerprint} from '../../dist/core/checkout.mjs';
export const withPriceConsent=execute=>(s,actor,command,clock)=>{if(command.type==='payment.simulate'){const o=s.orders.find(o=>o.id===command.payload.id);if(o)command={...command,payload:{...command.payload,pricingConsent:checkoutFingerprint(o)}};}return execute(s,actor,command,clock);};
