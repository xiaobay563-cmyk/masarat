import {existsSync} from 'node:fs';
export function validateDeployment(e){
 const problems=[];const origin=e.APP_ORIGIN||('https://'+e.APP_DOMAIN);let url;try{url=new URL(origin);}catch{}
 if(!url||url.protocol!=='https:'||url.pathname!=='/'||url.search||url.hash||url.username||url.password||!url.hostname.includes('.')||/example\.|\.invalid$|localhost/.test(url.hostname))problems.push('APP_DOMAIN must be your real DNS name with HTTPS');
 if(!/^\S+@\S+\.\S+$/.test(e.ADMIN_EMAIL||'')||/example\.invalid/.test(e.ADMIN_EMAIL||''))problems.push('ADMIN_EMAIL is required');
 if(typeof e.ADMIN_PASSWORD!=='string'||e.ADMIN_PASSWORD.length<20||e.ADMIN_PASSWORD.startsWith('replace-'))problems.push('Set a unique ADMIN_PASSWORD of at least 20 characters');
 if(!/^[A-Z2-7]{32,128}$/.test(e.ADMIN_TOTP_SECRET||''))problems.push('ADMIN_TOTP_SECRET must be a private Base32 authenticator seed');
 if(e.ENABLE_ACCOUNT_EMAIL==='true'){
  if(!e.SMTP_HOST||/[\s\r\n]/.test(e.SMTP_HOST))problems.push('SMTP_HOST is required for account email');
  if(!e.SMTP_USER||!e.SMTP_PASSWORD)problems.push('SMTP_USER and SMTP_PASSWORD are required for account email');
  const mailPort=Number(e.SMTP_PORT||465);if(!Number.isInteger(mailPort)||mailPort<1||mailPort>65535)problems.push('SMTP_PORT must be a valid implicit TLS submission port');
  if(!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(e.SMTP_FROM||''))problems.push('SMTP_FROM must be a valid sender address');
 }
 return problems;
}
if(process.argv[1]?.endsWith('preflight.mjs')){const problems=validateDeployment(process.env);if(!existsSync('/data'))problems.push('/data persistent volume is missing');if(problems.length){console.error(problems.join('\n'));process.exitCode=1;}else console.log('Configuration validated. Staging only: server booking and file endpoints available; payment, OTP and full UI sync remain incomplete.');}
