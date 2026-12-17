'use strict';
/* Actual bundled Tesseract WASM and PDF.js, Node canvas shims. This is not a browser-compatibility substitute. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 await import('pdfjs-dist/legacy/build/pdf.mjs');
 const T=require('tesseract.js');
 const {createCanvas,loadImage,GlobalFonts}=require('@napi-rs/canvas');
 globalThis.document={createElement:()=>createCanvas(1,1)};
 globalThis.createImageBitmap=async file=>{const img=await loadImage(Buffer.from(await file.arrayBuffer()));img.close=()=>{};return img;};
 globalThis.PDFLib=require('pdf-lib');
 let started=0;
 globalThis.Tesseract={createWorker:async(lang,oem,opts)=>{
  started++;
  const worker=await T.createWorker(lang,oem,{langPath:path.resolve(__dirname,'../../assets/browser-ocr/lang'),cacheMethod:'none',gzip:true,logger:opts.logger||(()=>{}),errorHandler:()=>{}});
  const recognize=worker.recognize, detect=worker.detect;
  worker.recognize=(canvas,...args)=>recognize(canvas.toBuffer('image/png'),...args);
  worker.detect=(canvas,...args)=>detect(canvas.toBuffer('image/png'),...args);
  return worker;
 }};
 const E=require('../../js/pf-ocr-engine.js'),engine=E.create({fontAssets:path.resolve(__dirname,'../../assets/browser-ocr/pdfjs/standard_fonts')+'/',assets:pathToFileURL(path.resolve(__dirname,'../../assets/browser-ocr')).href,dataAssets:'unused/example.pdf'});
 const fixture=async name=>new File([await fs.readFile(path.join(__dirname,'../fixtures/ocr',name))],name,{type:name.endsWith('png')?'image/png':'application/pdf'});
 // The device check exercises the actual packaged worker and independently reads its generated PDF.
 const create=document.createElement;document.createElement=()=>{const canvas=create();canvas.toBlob=callback=>callback(new Blob([canvas.toBuffer('image/png')],{type:'image/png'}));return canvas;};
 assert.deepEqual(await E.probe(engine,{language:'eng'}),{verified:true});started=0;
 const bilingual=createCanvas(1650,500),ctx=bilingual.getContext('2d');
 ctx.fillStyle='white';ctx.fillRect(0,0,bilingual.width,bilingual.height);
 ctx.fillStyle='black';ctx.font='64px sans-serif';
 ctx.fillText('Überweisung fällig am Donnerstag',60,155);
 ctx.fillText('Payment due on Thursday',60,310);
 const bilingualFile=new File([bilingual.toBuffer('image/png')],'bilingual.png',{type:'image/png'});
 assert.deepEqual(await E.probe(engine,{language:'deu+eng'}),{verified:true});
 const bilingualResult=await engine.process(bilingualFile,{language:'deu+eng'});
 assert(bilingualResult.text.includes('Überweisung fällig am Donnerstag'),bilingualResult.text);
 assert(bilingualResult.text.includes('Payment due on Thursday'),bilingualResult.text);
 console.log('OK: real bilingual OCR with German and English on a single page');
 started=0;
 const digital=await fixture('digital.pdf');assert.equal((await engine.process(digital)).file,digital);assert.equal(started,0);
 const blank=await fixture('blank.pdf');assert.equal((await engine.process(blank)).file,blank);assert.equal(started,0);
 for(const name of ['mixed-page.pdf','page-number-scan.pdf','mixed-sequence.pdf','image.png','rotated.pdf','hidden-ocr.pdf','hidden-partial.pdf']){
  const input=await fixture(name),result=await engine.process(input,{language:'eng'});
  if(process.env.PF_OCR_EVIDENCE_DIR){await fs.mkdir(process.env.PF_OCR_EVIDENCE_DIR,{recursive:true});await fs.writeFile(path.join(process.env.PF_OCR_EVIDENCE_DIR,name+'.pdf'),Buffer.from(await result.file.arrayBuffer()));}
  assert(result.ocrApplied,name);assert(result.text.includes('IMAGEPARTMARKER'),name+': image text missing: '+result.text);
  assert(result.text.includes('67890'),name);assert.equal(result.pages.length,result.pageCount);
  if(name==='mixed-page.pdf'){assert(result.text.includes('DIGITALANCHOR'));assert(result.text.includes('12345'));}
  if(name==='mixed-sequence.pdf'){assert.deepEqual(result.targets,[2]);assert.equal(result.pages[0].status,'existing');assert.equal(result.pages[2].status,'existing');assert.equal(result.pageCount,3);}
  const saved=await PDFLib.PDFDocument.load(await result.file.arrayBuffer());assert.equal(saved.getPageCount(),result.pageCount);
  // Read output with an independent fresh PDF.js extraction, not the OCR sidecar.
  const pdfjs=await import('../../assets/browser-ocr/pdfjs/pdf.mjs');const task=pdfjs.getDocument({data:new Uint8Array(await result.file.arrayBuffer()),standardFontDataUrl:path.resolve(__dirname,'../../assets/browser-ocr/pdfjs/standard_fonts')+'/'});const doc=await task.promise;
  let content='';for(let n=1;n<=doc.numPages;n++){content+=(await(await doc.getPage(n)).getTextContent()).items.map(x=>x.str).join(' ');}
  await task.destroy();assert(content.includes('IMAGEPARTMARKER'));assert.equal((content.match(/IMAGEPARTMARKER/g)||[]).length,1,name+' duplicated OCR layer');
  console.log('OK: real OCR '+name+' targets='+result.targets+' status='+result.status);
 }
 // The JPEG retains the original local rendering. Also exercise the CI host's
 // default sans-serif and a known, bundled font on the same small-print text.
 const smallWriter=require('../../js/pf-pdfbuild.js');
 function renderSmallPrint(font) {
  const page=createCanvas(2481,3508), ctx=page.getContext('2d');
  ctx.fillStyle='white'; ctx.fillRect(0,0,page.width,page.height); ctx.fillStyle='black';
  ctx.font='44px '+font;
  for(let line=0;line<15;line++) ctx.fillText('PAPERFLOW INVOICE DOCUMENT PAYMENT REFERENCE',120,180+line*100);
  ctx.font='32px '+font; ctx.fillText('Invoice amount EUR 1234.56',120,1900);
  ctx.font='20px '+font; ctx.fillText('Small print fee EUR 87.49',120,2100);
  const reduced=createCanvas(1838,2600); reduced.getContext('2d').drawImage(page,0,0,1838,2600);
  return reduced.toBuffer('image/jpeg',90);
 }
 const hostDefault=renderSmallPrint('sans-serif');
 try { console.error('Host fontconfig sans-serif: '+require('node:child_process').execFileSync('fc-match',['sans-serif'],{encoding:'utf8'}).trim()); }
 catch (_) { console.log('Host fontconfig unavailable; raster OCR tests continue'); }
 assert(GlobalFonts.registerFromPath(path.resolve(__dirname,'../../assets/browser-ocr/pdfjs/standard_fonts/LiberationSans-Regular.ttf'),'PaperflowOCRFixture'));
 const smallInputs=[
  ['original local fixture',await fs.readFile(path.join(__dirname,'../fixtures/ocr/small-print-original.jpg'))],
  ['host default sans-serif',hostDefault],
  ['bundled Liberation Sans',renderSmallPrint('PaperflowOCRFixture')],
 ];
 for(const [label,jpeg] of smallInputs) {
  const smallPdf=new File([smallWriter.build([{jpeg}])],'small-print.pdf',{type:'application/pdf'});
  const smallResult=await engine.process(smallPdf,{language:'eng'});
  const recognizedText=smallResult.text.replace(/\s+/g,' ');
  assert(recognizedText.includes('Invoice amount EUR 1234.56'),label+': '+smallResult.text);
  assert(recognizedText.includes('Small print fee EUR 87.49'),label+': '+smallResult.text);
  const smallTask=(await import('../../assets/browser-ocr/pdfjs/pdf.mjs')).getDocument({data:new Uint8Array(await smallResult.file.arrayBuffer())});
  const smallDoc=await smallTask.promise;
  const smallText=(await(await smallDoc.getPage(1)).getTextContent()).items.map(item=>item.str).join(' ').replace(/\s+/g,' ');
  assert(smallText.includes('Small print fee EUR 87.49'),label+': '+smallText);
  await smallTask.destroy();
  console.log('OK: small-print invoice OCR and searchable PDF: '+label);
 }
 // Exercise the exact phone PDF writer, two ordered JPEG captures, scanner orchestration and a fresh reader.
 const writer=require('../../js/pf-pdfbuild.js'),scanner=require('../../js/pf-scan-ocr.js');
 const photo=await loadImage(await fs.readFile(path.join(__dirname,'../fixtures/ocr/image.png')));
 const captures=[1,2].map(n=>{const c=createCanvas(photo.width,photo.height),ctx=c.getContext('2d');ctx.drawImage(photo,0,0);ctx.fillStyle='black';ctx.font='48px sans-serif';ctx.fillText('SCANNER PAGE '+n,80,photo.height-80);return {jpeg:c.toBuffer('image/jpeg',95)};});
 const capture=new File([writer.build(captures,{title:'Scanner proof'})],'phone-scan.pdf',{type:'application/pdf'});
 const scan=scanner.create({recognize:(file,opts)=>engine.process(file,opts)});
 const recognized=await scan.recognize(capture,{language:'eng'});
 assert.equal(recognized.pageCount,2);assert.equal(recognized.pages.length,2);
 const reader=await import('../../assets/browser-ocr/pdfjs/pdf.mjs');
 const task=reader.getDocument({data:new Uint8Array(await recognized.file.arrayBuffer())});const doc=await task.promise;
 for(let page=1;page<=2;page++){
  const text=(await(await doc.getPage(page)).getTextContent()).items.map(x=>x.str).join(' ').replace(/\s+/g,' ');
  assert(text.includes('IMAGEPARTMARKER'));assert(text.includes('SCANNER PAGE '+page),'page '+page+': '+text);
  assert.equal((text.match(/IMAGEPARTMARKER/g)||[]).length,1);assert.equal((text.match(/SCANNER PAGE/g)||[]).length,1);
 }
 await task.destroy();
 if(process.env.PF_OCR_EVIDENCE_DIR){await fs.writeFile(path.join(process.env.PF_OCR_EVIDENCE_DIR,'phone-capture.pdf'),Buffer.from(await capture.arrayBuffer()));await fs.writeFile(path.join(process.env.PF_OCR_EVIDENCE_DIR,'phone-searchable.pdf'),Buffer.from(await recognized.file.arrayBuffer()));}
 console.log('OK: real phone JPEG PDF -> scanner OCR -> two ordered searchable pages, one text layer');
 const uploadDoc=await PDFLib.PDFDocument.create();
 for(let n=1;n<=20;n++){
  const page=uploadDoc.addPage([480,280]);
  page.drawText('UPLOAD PAGE '+String(n).padStart(2,'0'),{x:60,y:160,size:28});
 }
 const uploadPdf=new File([await uploadDoc.save()],'twenty-page-upload.pdf',{type:'application/pdf'});
 const uploadResult=await engine.process(uploadPdf,{force:true,language:'eng',limits:{maxBytes:40*1024*1024,maxPages:20}});
 assert.equal(uploadResult.pageCount,20);assert(uploadResult.ocrApplied);
 const uploadTask=reader.getDocument({data:new Uint8Array(await uploadResult.file.arrayBuffer())});const uploadOutput=await uploadTask.promise;
 assert.equal(uploadOutput.numPages,20);
 for(let n=1;n<=20;n++){
  const text=(await(await uploadOutput.getPage(n)).getTextContent()).items.map(x=>x.str).join(' ').replace(/\s+/g,' ');
  assert(text.includes('UPLOAD PAGE '+String(n).padStart(2,'0')),'page '+n+': '+text);
 }
 await uploadTask.destroy();
 console.log('OK: 20 upload pages processed by real WASM, searchable text and page order preserved');
 const {scan:rotatedScan,scannedPdf}=require('./ocr-orientation-fixtures.js');
 const angles=[0,90,180,270];
 const rotatedInput=new File([await scannedPdf(angles)],'rotated-scans.pdf',{type:'application/pdf'});
 const rotatedResult=await engine.process(rotatedInput,{language:'eng',force:true});
 assert.deepEqual(rotatedResult.pages.map(page=>page.rotationApplied),[0,270,180,90]);
 const jpeg=new File([rotatedScan(180).toBuffer('image/jpeg',96)],'upside-down.jpg',{type:'image/jpeg'});
 const jpegResult=await engine.process(jpeg,{language:'eng'});
 assert.equal(jpegResult.pages[0].rotationApplied,180);
 for(const result of [rotatedResult,jpegResult]){
  const pdfTask=reader.getDocument({data:new Uint8Array(await result.file.arrayBuffer())});const pdf=await pdfTask.promise;
  assert.equal(pdf.numPages,result.pages.length);
  for(let n=1;n<=pdf.numPages;n++){
   const page=await pdf.getPage(n),text=(await page.getTextContent()).items.map(x=>x.str).join(' ').replace(/\s+/g,' ');
   assert(text.includes('PAPERFLOW ORIENTATION 12345'),'page '+n+': '+text);
   const viewport=page.getViewport({scale:1});
   assert(viewport.height>viewport.width,'upright page dimensions');
   const image=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height)),context=image.getContext('2d');
   await page.render({canvasContext:context,viewport}).promise;
   const [r,g,b]=context.getImageData(Math.round(viewport.width*.028),Math.round(viewport.height*.022),1,1).data;
   assert(r>140&&g<100&&b<100,'page '+n+' reference mark is upright and uncropped');
  }
  await pdfTask.destroy();
 }
 console.log('OK: real OSD corrects 90°, 180° and 270° scans, keeps upright pages, preserves visible content and searchable text');
 const priorWorker=globalThis.Tesseract;
 const ctrl=new AbortController(), closed=[];
 let detectionStarted;
 const entered=new Promise(resolve=>{detectionStarted=resolve;});
 globalThis.Tesseract={createWorker:async(lang)=>({
   setParameters:async()=>{},
   detect:()=>{detectionStarted();return new Promise(()=>{});},
   terminate:async()=>{closed.push(lang);},
 })};
 const interrupted=engine.process(jpeg,{signal:ctrl.signal});
 await entered;ctrl.abort();
 await assert.rejects(interrupted,{name:'AbortError'});
 assert.equal(closed.length,2);assert(closed.includes('osd'));
 let ocrClosed=false;
 globalThis.Tesseract={createWorker:async(lang)=>{
   if(lang==='osd')throw new Error('orientation_model_missing');
   return {setParameters:async()=>{},terminate:async()=>{ocrClosed=true;}};
 }};
 await assert.rejects(engine.process(jpeg),{code:'invalid',message:'orientation_model_missing'});
 assert(ocrClosed);
 globalThis.Tesseract=priorWorker;
 const forced=await engine.process(digital,{force:true,language:'eng'});assert(forced.ocrApplied);assert(forced.text.includes('DIGITALANCHOR'));
 const worker=globalThis.Tesseract;globalThis.Tesseract={createWorker:async()=>{throw new Error('model_missing');}};
 await assert.rejects(engine.process(await fixture('image.pdf')),{code:'invalid'});
 globalThis.Tesseract=worker;assert.equal((await engine.process(digital)).ocrApplied,false);
 console.log('OK: mixed documents/pages, page-number scan, PNG, PDF rotation, force, failure and worker cleanup with real WASM');
})().catch(error=>{console.error(error);process.exitCode=1;});
