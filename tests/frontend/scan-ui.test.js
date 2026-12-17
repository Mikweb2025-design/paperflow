'use strict';
/* Real scanner DOM and event handlers in jsdom; not a camera/Safari/worker compatibility test. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const {create}=require('../../js/pf-scan-ocr.js');
const base=path.join(__dirname,'../..');
const tick=async()=>{for(let n=0;n<6;n++)await new Promise(r=>setImmediate(r));};
function setup({allowed=true,supported=true,partial=false,failure=false,camera=false,scanPages=1,recognizedPages,scanAuto}={}){
 const dom=new JSDOM('<div id="pf-scan" data-browser-ocr="'+(allowed?'1':'0')+'" data-scan-auto="'+(scanAuto === false ? '0' : '1')+'" data-lang="en" data-app="/apps/paperflow/" data-uid="test"></div>',{url:'https://cloud.example.test/apps/paperflow/scan',runScripts:'outside-only'}),w=dom.window,calls=[];
 // jsdom does not implement native modal dialog methods.
 w.HTMLDialogElement.prototype.showModal=function(){ this.open=true; };
 w.HTMLDialogElement.prototype.close=function(){ this.open=false; this.dispatchEvent(new w.Event('close')); };
 const urls=new Map();let seq=0;
 w.File=File;w.AbortController=AbortController;w.URL.createObjectURL=blob=>{const url='blob:proof-'+(++seq);urls.set(url,blob);return url;};w.URL.revokeObjectURL=url=>{urls.delete(url);};w.PF={browserOcr:{support:()=>({supported})}};
 const output={status:partial?'needs_review':'succeeded',file:new File(['pdf'],'scan.pdf'),pages:recognizedPages||[{page:1,text:'Invoice MIXED-42, 119.00 EUR'}]};
 const candidate={id:'a',source:'browser',status:output.status,pages:output.pages};
 const deps={recognize:async(file)=>{calls.push(['recognize',file]);if(failure)throw Error('worker_failed');return output;},hash:async()=> 'hash',upload:async(p,f,d)=>{calls.push(['upload',p]);return p.endsWith('/browser')?{latest:'a',attempts:{a:candidate}}:{id:'s',inputSha256:'hash'};},request:async(m,p,d)=>{calls.push([m,p,d]);return m==='GET'?{status:'staged',attempts:{}}:{name:'scan.pdf',fileId:1,reviewRequired:true};}};
 w.PFScanOcr={browser:()=>create(deps)};
 for(const name of ['pf-pdfbuild','pf-scan'])w.eval(fs.readFileSync(path.join(base,'js/'+name+'.js'),'utf8'));
 w.PFScan.App.prototype.startCamera=()=>{};w.PFScan.App.prototype.registerSW=()=>{};w.PFScan.App.prototype.loop=()=>{};
 const app=w.PFScan.boot();
 // A valid JPEG header suffices for DOM wiring; full JPEG decoding/OCR is tested in ocr-real.test.js.
 const jpeg=new Uint8Array([255,216,255,192,0,17,8,0,10,0,10,3,1,17,0,2,17,0,3,17,0,255,217]);
 if (!camera) { app.pages=Array.from({length:scanPages},(_,i)=>({id:'p'+(i+1),jpeg,thumb:'data:image/png;base64,',job:null}));app.openReview(); }
 const button=text=>[...(!app.sheet.hidden ? app.sheet : w.document).querySelectorAll('button')].find(x=>x.textContent===text||x.getAttribute('aria-label')===text);
 return {dom,w,app,calls,button,output,urls};
}
async function checkCaptureQuality() {
 const {dom,w,app,calls,button,urls}=setup({camera:true});
 try {
  let liveFrame='first', quality='blur';
  const draws=new WeakMap(), checked=[];
  w.Blob=Blob;
  w.matchMedia=()=>({matches:true});
  w.createImageBitmap=async blob=>({width:32,height:24,frame:await blob.text()});
  w.ImageData=function(data,width,height){ Object.assign(this,{data,width,height}); };
  w.HTMLCanvasElement.prototype.getContext=function(){
   const canvas=this;
   return {
    drawImage(source){ draws.set(canvas,source===app.video ? liveFrame : draws.get(source)||source.frame); },
    getImageData(){
     const {width,height}=canvas;
     return {data:new Uint8ClampedArray(width*height*4),width,height,frame:draws.get(canvas)};
    },
    putImageData(){},
   };
  };
  w.HTMLCanvasElement.prototype.toBlob=function(callback){ callback(new Blob([draws.get(this)||'encoded'])); };
  Object.defineProperties(app.video,{videoWidth:{value:32},videoHeight:{value:24}});
  app.stream={getTracks:()=>[]};
  app.autoRotate=false;
  app.openEditor=page=>{ app.screen='editor'; app.editPage=page; };
  w.PFScan.detect=img=>({quad:w.PFScan.insetQuad(img.width,img.height,0.1)});
  w.PFScan.outputSize=()=>({width:32,height:24});
  w.PFScan.orientation=()=>0;
  w.PFScan.captureQuality=img=>{ checked.push(img.frame); return quality; };

  app.shutter.click();
  await tick();
  assert.equal(app.sheet.querySelector('h2').textContent,'Capture may be blurry');
  assert.equal(w.document.activeElement,button('Retake'));
  assert.equal(app.pages.length,0);
  button('Retake').click();
  await tick();
  assert(app.sheet.hidden);
  assert(!app.cam.inert && !app.busy);
  assert.equal(app.pages.length,0);
  assert.equal(calls.length,0);

  liveFrame='second';
  app.setAuto(true);
  for(let i=0;i<8;i++) app.detectFrame(2000+100*i);
  await tick();
  assert(!app.sheet.hidden);
  assert.equal(app.pages.length,0);
  const warningImage = app.sheet.querySelector('img');
  assert(warningImage && urls.has(warningImage.src), 'warning shows the processed page, not the low-resolution raw frame');
  const warningBytes = new Uint8Array(await urls.get(warningImage.src).arrayBuffer());
  button('Enlarge photo').click();
  assert(app.sheet.querySelector('.pfs-ocr-photo-frame').classList.contains('zoomed'));
  assert.equal(button('Enlarge photo').getAttribute('aria-pressed'), 'true');
  liveFrame='third';
  button('Use anyway').click();
  await tick();
  assert.equal(app.screen,'camera');
  assert.equal(app.pages.length,1);
  assert.equal(await app.pages[0].srcBlob.text(),'second');
  assert.deepEqual(Array.from(app.pages[0].jpeg), Array.from(warningBytes), 'accepted page matches warning preview');
  assert(!urls.has(warningImage.src), 'temporary preview URL is released');
  assert.deepEqual(checked,['first','second']);
  assert.equal(calls.length,0);

  quality='clear';
  app.motion = { recent: () => true, update: () => {} };
  app.shutter.click();
  await tick();
  assert.equal(app.sheet.querySelector('h2').textContent,'Camera movement detected');
  assert.equal(app.pages.length,1);
  button('Retake').click();
  await tick();
  app.motion = { recent: () => false, update: () => {} };
  app.shutter.click();
  await tick();
  assert(app.sheet.hidden);
  assert.equal(app.pages.length,2);
  assert.equal(app.editPage,app.pages[1]);
  assert.equal(await app.pages[1].srcBlob.text(),'third');
  assert.deepEqual(checked,['first','second','third','third']);
  app.screen = 'camera';
  app.motion = { recent: () => true, update: () => {} };
  const automaticCapture = app.capture('auto');
  await tick();
  assert.equal(app.sheet.querySelector('h2').textContent,'Camera movement detected');
  button('Use anyway').click();
  await automaticCapture;
  assert.equal(app.pages.length,3, 'automatic capture can be retained after a movement warning');
  const savedWarp = w.PFScan.warp, savedError = w.console.error;
  w.PFScan.warp = () => { throw new Error('preview unavailable'); };
  w.console.error = () => {};
  try {
    const unavailable = app.capture('auto');
    await tick();
    assert(app.sheet.querySelector('canvas'), 'original frame is shown if processing failed');
    assert(app.sheet.textContent.includes('processed preview is unavailable'));
    assert(!button('Enlarge photo'));
    button('Retake').click();
    await unavailable;
    assert.equal(app.pages.length, 3, 'a failed preview can be safely retaken');
  } finally { w.PFScan.warp = savedWarp; w.console.error = savedError; }
 } finally { dom.window.close(); }
}
async function checkDocumentReview() {
 const {dom,w,app,button,urls}=setup({scanPages:3});
 try {
  const preview=()=>app.review.querySelector('.pfs-review-photo img');
  const original=preview().src;
  assert.equal(urls.get(original).size,app.pages[0].jpeg.length, 'large preview uses the processed page, not its thumbnail');
  assert(app.review.textContent.includes('Page 1 of 3'));
  const frame=app.review.querySelector('.pfs-review-photo');
  const zoom=button('Enlarge photo');
  assert.equal(zoom.getAttribute('aria-pressed'),'false');
  assert(zoom.querySelector('svg'), 'zoom has a labelled icon');
  zoom.click();
  assert(frame.classList.contains('zoomed'));
  assert.equal(zoom.getAttribute('aria-pressed'),'true');
  assert.equal(zoom.textContent,'Fit photo');
  assert.equal(preview().src,original, 'zoom keeps the full processed image');
  frame.scrollTop=20; frame.scrollLeft=20;
  zoom.click();
  assert(!frame.classList.contains('zoomed'));
  assert.equal(zoom.getAttribute('aria-pressed'),'false');
  assert.equal(frame.scrollTop,0); assert.equal(frame.scrollLeft,0);
  const image=preview();
  frame.getBoundingClientRect=()=>({left:0,top:0,width:300,height:400});
  image.getBoundingClientRect=()=>({left:-frame.scrollLeft,top:-frame.scrollTop,width:parseFloat(image.style.width)||200,height:(parseFloat(image.style.width)||200)*1.5});
  function touch(type,points) {
   const event=new w.Event(type,{bubbles:true,cancelable:true});
   Object.defineProperty(event,'touches',{value:points.map(([clientX,clientY])=>({clientX,clientY}))});
   frame.dispatchEvent(event); return event;
  }
  assert(!touch('touchstart',[[50,50]]).defaultPrevented, 'one finger can scroll normally');
  assert(touch('touchstart',[[50,100],[150,100]]).defaultPrevented);
  assert(touch('touchmove',[[0,100],[200,100]]).defaultPrevented);
  assert(frame.classList.contains('zoomed'));
  assert.equal(image.style.width,'400px', 'pinch changes the width of the full processed image');
  assert.equal(zoom.getAttribute('aria-pressed'),'true');
  assert(touch('touchmove',[[-500,100],[500,100]]).defaultPrevented);
  assert.equal(image.style.width,'800px', 'zoom is capped at four times the fitted size');
  touch('touchend',[[50,50]]);
  assert(!touch('touchmove',[[60,60]]).defaultPrevented, 'a single finger can pan after the pinch');
  zoom.click();
  assert.equal(image.style.width,'');
  assert(!frame.classList.contains('zoomed'));
  zoom.click();
  const tools=app.review.querySelector('.pfs-review-tools');
  assert.deepEqual([...tools.querySelectorAll('button')].map(b=>b.textContent), ['Rotate','Edit corners','Delete','More']);
  button('More').click();
  assert(app.tools.open, 'More opens the modal tool sheet');
  app.tools.querySelector('summary').click();
  assert(app.tools.querySelector('details').open, 'page sorting is available in the tool sheet');
  app.tools.querySelector('[data-id="p3"] .pfs-move-earlier').click();
  assert.deepEqual(Array.from(app.pages,p=>p.id),['p1','p3','p2']);
  assert(app.tools.open && app.tools.querySelector('details').open, 'sorting leaves the tool sheet open');
  assert.equal(app.tools.querySelector('[aria-label="Look"]').value,'color');
  assert(app.tools.querySelector('input[type=checkbox]').checked, 'automatic rotation remains available');
  app.tools.lastElementChild.click();
  assert(!app.tools.open);
  assert.equal(w.document.activeElement,button('More'));

  button('Next page').click();
  assert(app.review.textContent.includes('Page 2 of 3'));
  assert(!app.review.querySelector('.pfs-review-photo').classList.contains('zoomed'), 'page navigation starts fitted');
  assert(!urls.has(original), 'old page preview is released');
  let edited=null;
  app.openEditor=(page)=>{edited=page.id;};
  button('Edit corners').click();
  assert.equal(edited,'p3', 'corner editing targets the selected page after reordering');
  button('Continue').click();
  assert(app.review.querySelector('.pfs-transfer'));
  const ocr=app.review.querySelector('input[type=checkbox]');
  ocr.checked=false; ocr.dispatchEvent(new w.Event('change'));
  assert(button('Save image PDF without OCR').classList.contains('pfs-btn-primary'));
  assert(button('Recognise text and review').hidden);
  ocr.checked=true; ocr.dispatchEvent(new w.Event('change'));
  assert(!button('Recognise text and review').hidden);
  app.nameInput.value='my scan';
  button('Back to captured pages').click();
  button('Page 3').click();
  assert.equal(app.reviewPageId,'p2');
  assert(button('Next page').disabled);
  button('Continue').click();
  assert.equal(app.nameInput.value,'my scan', 'filename survives returning to the document and selecting another page');
  button('Back to captured pages').click();
  button('Add page').click();
  assert.equal(app.screen,'camera');
  assert(!app.reviewPhotoUrl, 'preview is released when returning to the camera');
 } finally { dom.window.close(); }
}
async function checkPageReview() {
 const {dom,w,app,calls,button,urls}=setup({scanPages:3,partial:true,recognizedPages:[
  {page:3,text:'Third page'},
  {page:1,text:'First page'},
  {page:2,status:'failed',text:''},
 ]});
 const position=()=>app.sheet.querySelector('h3').textContent;
 const photo=()=>app.sheet.querySelector('img');
 try {
  await app.save();
  assert.equal(position(),'Page 2 of 3');
  const pageLayout=app.sheet.querySelector('.pfs-ocr-page');
  assert(pageLayout.querySelector('.pfs-ocr-views').compareDocumentPosition(pageLayout.querySelector('.pfs-ocr-navigation')) & w.Node.DOCUMENT_POSITION_FOLLOWING, 'the page preview precedes its navigation');
  assert(app.sheet.textContent.includes('Check this page'));
  assert(!app.sheet.textContent.includes('No text recognised'), 'a failed recognition is not described as an empty page');
  assert.equal(app.sheet.querySelector('textarea').value,'');
  assert.equal(w.document.activeElement.tagName,'H2');
  for (const label of ['Retake this page', 'Open result PDF', 'Back to captured pages', 'Keep incomplete PDF for review']) { assert([...app.sheet.querySelectorAll('button, a')].find(el=>el.textContent === label)?.querySelector('svg'), label + ' has an icon'); }
  const secondPhoto=photo().src;
  assert.equal(urls.get(secondPhoto).type,'image/jpeg');
  assert.equal(urls.get(secondPhoto).size,app.pages[1].jpeg.length);
  button('Next page').click();
  assert.equal(position(),'Page 3 of 3');
  assert(!urls.has(secondPhoto));
  assert.equal(app.sheet.querySelector('textarea').value,'Third page');
  assert(button('Next page').disabled);
  button('Text').click();
  assert.equal(app.sheet.querySelector('.pfs-ocr-views').dataset.view,'text');
  button('Photo').click();
  button('Enlarge photo').click();
  assert(app.sheet.querySelector('.pfs-ocr-photo-frame').classList.contains('zoomed'));
  button('Previous page').click();
  assert.equal(position(),'Page 2 of 3');
  assert(!app.sheet.querySelector('.pfs-ocr-photo-frame').classList.contains('zoomed'));
  button('Previous page').click();
  assert.equal(app.sheet.querySelector('textarea').value,'First page');
  assert(button('Previous page').disabled);
  button('Next page').click();
  button('Retake this page').click();
  await tick();
  assert(app.sheet.hidden);
  assert(!app.review.inert);
  assert.equal(app.screen,'camera');
  assert.equal(app.retakePage.id,'p2');
  assert.deepEqual(Array.from(app.pages,p=>p.id),['p1','p2','p3']);
  assert.equal(urls.size,0);
  assert.deepEqual(calls.map(call=>call[0]),['recognize']);

  app.openReview();
  assert.equal(app.retakePage,null);
  assert.deepEqual(Array.from(app.pages,p=>p.id),['p1','p2','p3']);
  await app.save();
  button('Retake this page').click();
  await tick();
  app.addPage({...app.pages[1],id:'replacement'});
  assert.deepEqual(Array.from(app.pages,p=>p.id),['p1','replacement','p3']);
  assert.equal(app.retakePage,null);
 } finally { dom.window.close(); }
}
(async()=>{
 let pref=setup({camera:true}); assert.equal(pref.app.auto,true, 'automatic capture is the default');
 assert(pref.app.btnAuto.closest('.pfs-bottom')); assert(pref.app.btnInstall.closest('.pfs-bottom'));
 assert(!pref.app.btnAuto.closest('.pfs-top')); pref.app.btnAuto.click(); assert.equal(pref.app.auto,false);
 assert.equal(pref.app.btnInstall.hidden,false,'installation help remains available without a browser install event');
 pref.app.btnInstall.click(); assert(!pref.app.iosTip.hidden); assert(pref.app.iosTip.textContent.includes('browser menu'));
 const installEvent=new pref.w.Event('beforeinstallprompt',{cancelable:true});
 let prompted=false; installEvent.prompt=()=>{prompted=true;}; installEvent.userChoice=Promise.resolve({outcome:'dismissed'});
 pref.w.dispatchEvent(installEvent); assert(installEvent.defaultPrevented); pref.app.btnInstall.click(); await tick();
 assert(prompted && !pref.app.btnInstall.hidden,'dismissing the native prompt keeps installation help available');
 pref.w.dispatchEvent(new pref.w.Event('appinstalled')); assert(pref.app.btnInstall.hidden,'installed event hides the installation button');
 pref.dom.window.close();
 pref=setup({camera:true,scanAuto:false}); assert.equal(pref.app.auto,false, 'manual user preference is applied on start'); pref.dom.window.close();
 let x=setup();assert(x.app.useOcr);x.button('Continue').click();assert.equal(x.app.review.querySelector('input[type=checkbox]:last-of-type').checked,true);
 await x.app.save();assert.equal(x.calls.length,1);assert.equal(x.app.sheet.querySelector('textarea').value,'Invoice MIXED-42, 119.00 EUR');assert(x.app.sheet.querySelector('textarea').readOnly);
 x.button('Save searchable PDF for review').click();await tick();assert(x.app.sheet.textContent.includes('Saved for review'));assert.equal(x.calls.filter(c=>c[0]==='POST').length,1);assert.equal(x.calls.find(c=>c[0]==='POST')[2].reviewRequired,true);x.dom.window.close();
 x=setup({partial:true});await x.app.save();let save=x.button('Keep incomplete PDF for review');assert(save.disabled);save.click();await tick();assert.equal(x.calls.length,1);
 assert(x.app.sheet.querySelector('.pfs-ocr-ack').compareDocumentPosition(save) & x.w.Node.DOCUMENT_POSITION_FOLLOWING, 'the required acknowledgement precedes the primary action');
 const ack=x.app.sheet.querySelector('input[type=checkbox]');ack.checked=true;ack.dispatchEvent(new x.w.Event('change'));assert(!save.disabled);save.click();await tick();assert(x.app.sheet.textContent.includes('Saved for review'));x.dom.window.close();
 x=setup();await x.app.save();x.button('Back to captured pages').click();await tick();assert(x.app.sheet.hidden);assert.equal(x.app.pages.length,1);assert.equal(x.calls.length,1);x.dom.window.close();
 x=setup({failure:true});await x.app.save();assert(x.app.sheet.textContent.includes('Your captured pages are retained'));assert.equal(x.app.pages.length,1);assert.equal(x.calls.length,1);assert(x.button('Try again')||x.button('Retry'));x.dom.window.close();
 for(const opts of [{allowed:false},{supported:false}]){x=setup(opts);assert(!x.app.useOcr);x.button('Continue').click();assert(x.button('Save image PDF without OCR'));assert(x.app.review.querySelector('input[type=checkbox]').disabled);x.dom.window.close();}
 x=setup();x.app.buildScanFile=async()=>new File([new Uint8Array(51*1024*1024)],'large.pdf');await x.app.save();assert(x.app.sheet.textContent.includes('input: 51.0 MiB'));assert(x.app.sheet.textContent.includes('Your photos are still here'));assert.equal(x.app.pages.length,1);assert.equal(x.calls.length,0);x.dom.window.close();
 x=setup();x.app.pages=Array(6).fill(x.app.pages[0]);await x.app.save();assert.equal(x.calls.length,0);assert(x.app.sheet.textContent.includes('at most five pages'));x.dom.window.close();
 x=setup({recognizedPages:[{page:1,text:''}]}); await x.app.save();
 assert(x.app.sheet.textContent.includes('No text recognised'), 'a completed page with no text remains distinguishable from failure'); x.dom.window.close();
 x=setup(); x.button('Continue').click(); x.app.nameInput.value='raw';
 x.w.PFScan.uploadPdf=async (cfg,name,pdf)=>{ assert.equal(name,'raw.pdf'); assert.equal(pdf.type,'application/pdf'); return name; };
 x.button('Save image PDF without OCR').click(); await tick();
 assert(x.app.sheet.querySelector('.pfs-complete')); assert.equal(x.app.lastSaved,'raw.pdf');
 assert.equal(x.calls.length,0,'saving without OCR bypasses recognition even when OCR is enabled');
 x.button('Scan another').click(); assert.equal(x.app.screen,'camera'); assert.equal(x.app.pages.length,0); x.dom.window.close();
 await checkDocumentReview();
 await checkCaptureQuality();
 await checkPageReview();
 console.log('OK: scanner DOM: OCR confirmation, capture quality in both modes, page navigation, full photo, zoom and safe replacement');
})().catch(e=>{console.error(e);process.exitCode=1;});
