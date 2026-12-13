'use strict';
/* Synthetic five photographed pages: real OCR and independent output text read. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 await import('pdfjs-dist/legacy/build/pdf.mjs');const T=require('tesseract.js'),{createCanvas,loadImage}=require('@napi-rs/canvas');
 globalThis.document={createElement:()=>createCanvas(1,1)};globalThis.PDFLib=require('pdf-lib');
 globalThis.Tesseract={createWorker:async(lang,oem,opts)=>{
  const worker=await T.createWorker(lang,oem,{
   langPath:path.resolve('assets/browser-ocr/lang'),cacheMethod:'none',gzip:true,
   logger:opts.logger||(()=>{}),errorHandler:()=>{},
  });
  const recognize=worker.recognize,detect=worker.detect;
  worker.recognize=(canvas,...args)=>recognize(canvas.toBuffer('image/png'),...args);
  worker.detect=(canvas,...args)=>detect(canvas.toBuffer('image/png'),...args);
  return worker;
 }};
 const E=require('../../js/pf-ocr-engine.js'),writer=require('../../js/pf-pdfbuild.js'),engine=E.create({fontAssets:path.resolve('assets/browser-ocr/pdfjs/standard_fonts')+'/',assets:pathToFileURL(path.resolve('assets/browser-ocr')).href,dataAssets:'unused/example.pdf'});
 const source=await loadImage(await fs.readFile('tests/fixtures/ocr/image.png'));let pages=[];
 for(let n=1;n<=5;n++){const c=createCanvas(source.width,source.height),ctx=c.getContext('2d');ctx.drawImage(source,0,0);if(process.env.PF_PHOTO_NOISE){const img=ctx.getImageData(0,0,c.width,c.height);let seed=n;for(let i=0;i<img.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const delta=process.env.PF_PHOTO_NOISE==='strong'?((seed>>>24)&127)-63:((seed>>>24)&31)-15;for(let k=0;k<3;k++)img.data[i+k]=Math.max(0,Math.min(255,img.data[i+k]+delta));}ctx.putImageData(img,0,0);}ctx.fillStyle='black';ctx.font='48px sans-serif';ctx.fillText('SCANNER PAGE '+n,80,source.height-80);pages.push({jpeg:c.toBuffer('image/jpeg',90)});}
 const input=new File([writer.build(pages)],'five-pages.pdf',{type:'application/pdf'}),start=Date.now();
 try {const result=await engine.process(input,{language:'eng'});const pdfjs=await import('../../assets/browser-ocr/pdfjs/pdf.mjs');const task=pdfjs.getDocument({data:new Uint8Array(await result.file.arrayBuffer())});const doc=await task.promise;assert.equal(doc.numPages,5);for(let i=1;i<=5;i++){const text=(await(await doc.getPage(i)).getTextContent()).items.map(x=>x.str).join(' ').replace(/\s+/g,' ');assert(text.includes('IMAGEPARTMARKER'));assert(text.includes('SCANNER PAGE '+i));}await task.destroy();console.log(JSON.stringify({inputBytes:input.size,outputBytes:result.file.size,pages:result.pageCount,status:result.status,elapsedSeconds:(Date.now()-start)/1000,independentTextCheck:'all five pages and order passed',environment:'Node WASM, synthetic pages'+(process.env.PF_PHOTO_NOISE?' with noise':'')+'; not iPad or real photo'},null,2));}
 catch(e){console.error(JSON.stringify({inputBytes:input.size,elapsedSeconds:(Date.now()-start)/1000,error:e.code||e.message}));process.exitCode=1;}
})().catch(e=>{console.error(e);process.exitCode=1;});
