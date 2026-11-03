import {clamavScanner} from '../server/clamav.mjs';
const scan=clamavScanner({host:process.env.CLAMAV_HOST||'clamav',port:Number(process.env.CLAMAV_PORT||3310)});
// EICAR is a harmless standard antivirus test string, never a live malware sample.
const sample=Buffer.from('WDVPIVAlQEFQWzRcUFpYNTQoUF4pN0NDKTd9JEVJQ0FSLVNUQU5EQVJELUFOVElWSVJVUy1URVNULUZJTEUhJEgrSCo=','base64');
if(await scan({bytes:Buffer.from('%PDF-1.4\nMasarat benign scanner check')})!=='clean')throw Error('benign-scan-failed');
if(await scan({bytes:sample})!=='infected')throw Error('eicar-detection-failed');
console.log('PASS: ClamAV accepts benign bytes and detects the harmless EICAR test string.');
