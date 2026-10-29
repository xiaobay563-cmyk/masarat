import {cpSync,mkdirSync} from 'node:fs';
mkdirSync('dist/vendor/pdfjs',{recursive:true});
for(const file of ['pdf.mjs','pdf.worker.mjs'])cpSync('node_modules/pdfjs-dist/build/'+file,'dist/vendor/pdfjs/'+file);
for(const file of ['cmaps','standard_fonts','LICENSE'])cpSync('node_modules/pdfjs-dist/'+file,'dist/vendor/pdfjs/'+file,{recursive:true});
