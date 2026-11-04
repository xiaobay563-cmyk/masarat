// Local test-only SMTP server. The adjacent certificate/key are public fixtures,
// never production credentials; the server listens only on loopback.
import tls from 'node:tls';import {readFileSync} from 'node:fs';
export async function smtpFixture({rejectAuth=false,rejectData=false}={}){
 const messages=[],commands=[],sockets=new Set();
 const server=tls.createServer({key:readFileSync(new URL('./test-key.pem',import.meta.url)),cert:readFileSync(new URL('./test-cert.pem',import.meta.url))},socket=>{
  sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.on('error',()=>{});socket.setEncoding('utf8');socket.write('220 localhost test SMTP\r\n');let buffer='',data=false,parts=[];
  socket.on('data',chunk=>{buffer+=chunk;let p;while((p=buffer.indexOf('\r\n'))>=0){const line=buffer.slice(0,p);buffer=buffer.slice(p+2);if(data){if(line==='.') {data=false;messages.push(parts.join('\r\n'));parts=[];socket.write(rejectData?'451 retry later\r\n':'250 accepted\r\n');}else parts.push(line);continue;}commands.push(line.startsWith('AUTH ')?'AUTH [redacted]':line);if(line.startsWith('EHLO '))socket.write('250-localhost\r\n250 AUTH PLAIN\r\n');else if(line.startsWith('AUTH '))socket.write(rejectAuth?'535 rejected\r\n':'235 authenticated\r\n');else if(line.startsWith('MAIL FROM:')||line.startsWith('RCPT TO:'))socket.write('250 ok\r\n');else if(line==='DATA'){data=true;socket.write('354 send data\r\n');}else if(line==='QUIT')socket.end('221 bye\r\n');else socket.write('500 unsupported\r\n');}});
 });server.on('tlsClientError',()=>{});await new Promise(r=>server.listen(0,'127.0.0.1',r));return {port:server.address().port,messages,commands,ca:readFileSync(new URL('./test-cert.pem',import.meta.url)),close:async()=>{for(const s of sockets)s.destroy();await new Promise(r=>server.close(r));}};
}
export function linkFromMessage(raw){const body=Buffer.from(raw.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\s/g,''),'base64').toString();return body.match(/https:\/\/\S+/)?.[0];}
