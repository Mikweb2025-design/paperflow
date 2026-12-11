'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs/promises'), path = require('node:path');
const {pathToFileURL} = require('node:url');
const S = require('../../js/pf-stack-engine.js'), I = require('../../js/pf-import.js');
(async () => {
  await import('pdfjs-dist/legacy/build/pdf.mjs');
  const {createCanvas} = require('@napi-rs/canvas');
  globalThis.document = {createElement: tag => { assert.equal(tag,'canvas'); return createCanvas(1,1); }};
  globalThis.PDFLib = require('pdf-lib'); const {PDFDocument} = PDFLib;
  assert(S.isSeparator('PAPERFLOW SEPARATOR',0,0)); assert(S.isSeparator('',0.9,0.2)); assert(!S.isSeparator('',0.9,0.9)); assert(!S.isSeparator('',0,0));
  assert.deepEqual(S.plan(['separator','keep','keep','separator','separator','keep','separator'],7),{groups:[[2,3],[6]],excluded:[1,4,5,7]});
  assert.deepEqual(S.plan(['keep','start','keep'],3).groups,[[1],[2,3]]);
  assert.throws(()=>S.plan(['separator'],1),/stack_empty/); assert.throws(()=>S.plan(['keep'],2),/stack_plan/); assert.throws(()=>S.plan(['evil'],1),/stack_plan/);
  const engine = S.create({fontAssets:path.resolve(__dirname,'../../assets/browser-ocr/pdfjs/standard_fonts')+'/',assets:pathToFileURL(path.resolve(__dirname,'../../assets/browser-ocr')).href});
  const source = await PDFDocument.create();
  const labels = ['FIRST-A','FIRST-B','PAPERFLOW SEPARATOR','SECOND-A'];
  for(const label of labels){
    const page=source.addPage([300,400]);
    if(label.includes('SEPARATOR')){
      const image=createCanvas(300,400),ctx=image.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,300,400);ctx.fillStyle='black';ctx.fillRect(0,0,300,64);
      page.drawImage(await source.embedPng(image.toBuffer('image/png')),{x:0,y:0,width:300,height:400});
    } else page.drawText(label,{x:20,y:200,size:12});
  }
  const file = new File([await source.save()],'stack.pdf',{type:'application/pdf'});
  const analysis=await engine.analyze(file);
  assert.deepEqual(analysis.pages.map(p=>p.separator),[false,false,true,false]);
  const parts=await engine.cut(file,['keep','keep','separator','keep']); assert.equal(parts.files.length,2);
  for(let i=0;i<2;i++){ const doc=await PDFDocument.load(await parts.files[i].arrayBuffer());assert.equal(doc.getPageCount(),i===0?2:1); }
  assert.equal((await engine.cut(file,['keep','keep','keep','keep'])).files[0],file);
  // Verify content and order independently of pdf-lib's writer using the shared PDF.js reader.
  const reader=require('../../js/pf-ocr-engine.js').create({fontAssets:path.resolve(__dirname,'../../assets/browser-ocr/pdfjs/standard_fonts')+'/',assets:pathToFileURL(path.resolve(__dirname,'../../assets/browser-ocr')).href});
  const first=await reader.process(parts.files[0]),second=await reader.process(parts.files[1]);
  assert(first.text.indexOf('FIRST-A')<first.text.indexOf('FIRST-B')); assert(!first.text.includes('SEPARATOR')); assert(second.text.includes('SECOND-A')); assert(!second.text.includes('FIRST'));
  const tooMany=await PDFDocument.create(); for(let n=0;n<31;n++)tooMany.addPage();
  await assert.rejects(engine.analyze(new File([await tooMany.save()],'long.pdf')),{code:'stack_pages'});
  await assert.rejects(engine.analyze(new File([await fs.readFile(path.join(__dirname,'../fixtures/pdf-text/encrypted.pdf'))],'protected.pdf')),{code:'password'});
  const ctrl=new AbortController();ctrl.abort();await assert.rejects(engine.analyze(file,{signal:ctrl.signal}),{name:'AbortError'});
  const uploaded=[]; let reviews=0;
  const result=await I.run([file],{signal:new AbortController().signal,ocr:false,status:()=>{},expand:async()=>parts.files,upload:async f=>{uploaded.push(f.name);return f.name;},error:async()=> 'skip',review:async()=>{reviews++;return true;}});
  assert.deepEqual(uploaded,['stack-part-1.pdf','stack-part-2.pdf']);assert.equal(result.uploaded.length,2);assert.equal(reviews,0);
  const counts={},sequence=[];
  const retried=await I.run([file],{signal:new AbortController().signal,ocr:true,status:()=>{},expand:async()=>parts.files,
    process:async f=>({file:f,staged:{id:f.name}}),upload:async f=>{counts[f.name]=(counts[f.name]||0)+1;sequence.push(f.name);if(f===parts.files[1]&&counts[f.name]===1)throw Error('network');return f.name;},
    error:async()=> 'retry',review:async()=>true});
  assert.equal(retried.uploaded.length,2);assert.equal(counts['stack-part-1.pdf'],1);assert.equal(counts['stack-part-2.pdf'],2);
  console.log('OK: stack detection, explicit dispositions, real PDF cutting/content order, limits, cancellation and import expansion');
})().catch(e=>{console.error(e);process.exitCode=1;});
