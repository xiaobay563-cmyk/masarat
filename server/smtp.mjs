import tls from 'node:tls';
import {normalizeEmail} from './account-recovery.mjs';
// RFC 8314 implicit TLS submission; AUTH PLAIN is sent only inside verified TLS.
// No downgrade to cleartext or disabled certificate verification is supported.
export function smtpMailer({host,port=465,user,password,from,ca,timeoutMs=30000}={}){
 if(typeof host!=='string'||!host||/[\s\r\n]/.test(host)||!Number.isInteger(port)||port<1||port>65535||typeof user!=='string'||!user||/[\0\r\n]/.test(user)||typeof password!=='string'||!password||/[\0\r\n]/.test(password)||!normalizeEmail(from))throw Error('smtp-configuration-invalid');
 return async function send({to,purpose,url,id}){
  if(!normalizeEmail(to)||!['reset','verify'].includes(purpose)||typeof id!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(id)||typeof url!=='string'||url.length>2048||new URL(url).protocol!=='https:')throw Error('smtp-message-invalid');
  const socket=tls.connect({host,port,servername:host,minVersion:'TLSv1.2',rejectUnauthorized:true,...(ca?{ca}:{})});
  let buffer='',lines=[],queue=[],waiter=null,failure=null;
  const fail=e=>{failure=e;if(waiter){const w=waiter;waiter=null;w.reject(e);}};
  const timer=setTimeout(()=>socket.destroy(Error('smtp-timeout')),timeoutMs);
  socket.setEncoding('utf8');socket.on('error',()=>fail(Error('smtp-transport-failed')));socket.on('close',()=>fail(Error('smtp-connection-closed')));
  socket.on('data',chunk=>{buffer+=chunk;if(buffer.length+lines.join('').length>32768){socket.destroy(Error('smtp-response-too-large'));return;}let p;while((p=buffer.indexOf('\r\n'))>=0){const line=buffer.slice(0,p);buffer=buffer.slice(p+2);if(!/^\d{3}[ -]/.test(line)){socket.destroy(Error('smtp-invalid-response'));return;}lines.push(line);if(line[3]===' '){const reply={code:Number(line.slice(0,3)),lines};lines=[];if(waiter){const w=waiter;waiter=null;w.resolve(reply);}else{queue.push(reply);if(queue.length>10)socket.destroy(Error('smtp-unsolicited-response'));}}}});
  const read=()=>failure?Promise.reject(failure):queue.length?Promise.resolve(queue.shift()):new Promise((resolve,reject)=>{waiter={resolve,reject};});
  const expect=async codes=>{const r=await read();if(!codes.includes(r.code))throw Error('smtp-command-rejected');return r;};
  const command=async(text,codes)=>{socket.write(text+'\r\n');return expect(codes);};
  try{
   await expect([220]);if(!socket.authorized)throw Error('smtp-tls-required');
   const hello=await command('EHLO masarat.local',[250]);if(!hello.lines.some(l=>/^250[ -]AUTH(?:=| )[^\r\n]*\bPLAIN\b/i.test(l)))throw Error('smtp-auth-unavailable');
   const credentials=Buffer.from('\0'+user+'\0'+password).toString('base64'),auth=await command('AUTH PLAIN '+credentials,[235,334]);if(auth.code===334)await command(credentials,[235]);
   await command('MAIL FROM:<'+normalizeEmail(from)+'>',[250]);await command('RCPT TO:<'+normalizeEmail(to)+'>',[250,251]);await command('DATA',[354]);
   const subject=purpose==='reset'?'Masarat: reset your password':'Masarat: verify your email';
   const text=purpose==='reset'?'مسارات — استعادة كلمة المرور\n\nاستخدم الرابط التالي خلال 15 دقيقة لتعيين كلمة مرور جديدة. إذا لم تطلب الاستعادة تجاهل هذه الرسالة.\n\n'+url+'\n\nلا تشارك الرابط مع أحد.':'مسارات — تأكيد البريد الإلكتروني\n\nسجل الدخول إلى حسابك ثم افتح الرابط التالي خلال 15 دقيقة لتأكيد ملكية البريد.\n\n'+url+'\n\nإذا لم تطلب ذلك تجاهل الرسالة.';
   const body=Buffer.from(text).toString('base64').match(/.{1,76}/g).join('\r\n');
   socket.write(['From: '+normalizeEmail(from),'To: '+normalizeEmail(to),'Subject: '+subject,'Date: '+new Date().toUTCString(),'Message-ID: <'+id+'@'+normalizeEmail(from).split('@')[1]+'>','MIME-Version: 1.0','Content-Type: text/plain; charset=utf-8','Content-Transfer-Encoding: base64','',''+body,'','.',''].join('\r\n'));
   await expect([250]);socket.end('QUIT\r\n');return {accepted:true};
  }finally{clearTimeout(timer);socket.destroy();}
 };
}
