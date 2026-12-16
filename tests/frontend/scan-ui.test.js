'use strict';
/* Real scanner DOM and event handlers in jsdom; not a camera/Safari/worker compatibility test. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const {create}=require('../../js/pf-scan-ocr.js');
const base=path.join(__dirname,'../..');
const tick=async()=>{for(let n=0;n<6;n++)await new Promise(r=>setImmediate(r));};
function setup({allowed=true,supported=true,partial=false,failure=false,camera=false,scanPages=1,recognizedPages}={}){
 const dom=new JSDOM('<div id="pf-scan" data-browser-ocr="'+(allowed?'1':'0')+'" data-lang="en" data-app="/apps/paperflow/" data-uid="test"></div>',{url:'https://cloud.example.test/apps/paperflow/scan',runScripts:'outside-only'}),w=dom.window,calls=[];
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
 const button=text=>[...w.document.querySelectorAll('button')].find(x=>x.textContent===text||x.getAttribute('aria-label')===text);
 return {dom,w,app,calls,button,output,urls};
}
async function checkCaptureQuality() {
 const {dom,w,app,calls,button}=setup({camera:true});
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
  assert(!app.sheet.hidden);
  assert.equal(app.pages.length,0);
  liveFrame='third';
  button('Use anyway').click();
  await tick();
  assert.equal(app.screen,'camera');
  assert.equal(app.pages.length,1);
  assert.equal(await app.pages[0].srcBlob.text(),'second');
  assert.deepEqual(checked,['first','second']);
  assert.equal(calls.length,0);

  quality='clear';
  app.shutter.click();
  await tick();
  assert(app.sheet.hidden);
  assert.equal(app.pages.length,2);
  assert.equal(app.editPage,app.pages[1]);
  assert.equal(await app.pages[1].srcBlob.text(),'third');
  assert.deepEqual(checked,['first','second','third']);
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
  assert(app.sheet.textContent.includes('No text recognised'));
  assert.equal(app.sheet.querySelector('textarea').value,'');
  assert.equal(w.document.activeElement.tagName,'H2');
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
 let x=setup();assert(x.app.useOcr);assert.equal(x.app.review.querySelector('input[type=checkbox]:last-of-type').checked,true);
 await x.app.save();assert.equal(x.calls.length,1);assert.equal(x.app.sheet.querySelector('textarea').value,'Invoice MIXED-42, 119.00 EUR');assert(x.app.sheet.querySelector('textarea').readOnly);
 x.button('Save searchable PDF for review').click();await tick();assert(x.app.sheet.textContent.includes('Saved for review'));assert.equal(x.calls.filter(c=>c[0]==='POST').length,1);assert.equal(x.calls.find(c=>c[0]==='POST')[2].reviewRequired,true);x.dom.window.close();
 x=setup({partial:true});await x.app.save();let save=x.button('Keep incomplete PDF for review');assert(save.disabled);save.click();await tick();assert.equal(x.calls.length,1);
 const ack=x.app.sheet.querySelector('input[type=checkbox]');ack.checked=true;ack.dispatchEvent(new x.w.Event('change'));assert(!save.disabled);save.click();await tick();assert(x.app.sheet.textContent.includes('Saved for review'));x.dom.window.close();
 x=setup();await x.app.save();x.button('Back to captured pages').click();await tick();assert(x.app.sheet.hidden);assert.equal(x.app.pages.length,1);assert.equal(x.calls.length,1);x.dom.window.close();
 x=setup({failure:true});await x.app.save();assert(x.app.sheet.textContent.includes('Your captured pages are retained'));assert.equal(x.app.pages.length,1);assert.equal(x.calls.length,1);assert(x.button('Try again')||x.button('Retry'));x.dom.window.close();
 for(const opts of [{allowed:false},{supported:false}]){x=setup(opts);assert(!x.app.useOcr);assert(x.button('Save image PDF without OCR'));assert(x.app.review.querySelectorAll('input[type=checkbox]')[1].disabled);x.dom.window.close();}
 x=setup();x.app.buildScanFile=async()=>new File([new Uint8Array(51*1024*1024)],'large.pdf');await x.app.save();assert(x.app.sheet.textContent.includes('input: 51.0 MiB'));assert(x.app.sheet.textContent.includes('Your photos are still here'));assert.equal(x.app.pages.length,1);assert.equal(x.calls.length,0);x.dom.window.close();
 x=setup();x.app.pages=Array(6).fill(x.app.pages[0]);await x.app.save();assert.equal(x.calls.length,0);assert(x.app.sheet.textContent.includes('at most five pages'));x.dom.window.close();
 await checkCaptureQuality();
 await checkPageReview();
 console.log('OK: scanner DOM: OCR confirmation, capture quality in both modes, page navigation, full photo, zoom and safe replacement');
})().catch(e=>{console.error(e);process.exitCode=1;});
