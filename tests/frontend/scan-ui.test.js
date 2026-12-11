'use strict';
/* Real scanner DOM and event handlers in jsdom; not a camera/Safari/worker compatibility test. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const {create}=require('../../js/pf-scan-ocr.js');
const base=path.join(__dirname,'../..');
const tick=async()=>{for(let n=0;n<6;n++)await new Promise(r=>setImmediate(r));};
function setup({allowed=true,supported=true,partial=false,failure=false}={}){
 const dom=new JSDOM('<div id="pf-scan" data-browser-ocr="'+(allowed?'1':'0')+'" data-lang="en" data-app="/apps/paperflow/" data-uid="test"></div>',{url:'https://cloud.example.test/apps/paperflow/scan',runScripts:'outside-only'}),w=dom.window,calls=[];
 w.File=File;w.AbortController=AbortController;w.URL.createObjectURL=()=> 'blob:proof';w.URL.revokeObjectURL=()=>{};w.PF={browserOcr:{support:()=>({supported})}};
 const output={status:partial?'needs_review':'succeeded',file:new File(['pdf'],'scan.pdf'),pages:[{page:1,text:'Invoice MIXED-42, 119.00 EUR'}]};
 const candidate={id:'a',source:'browser',status:output.status,pages:output.pages};
 const deps={recognize:async(file)=>{calls.push(['recognize',file]);if(failure)throw Error('worker_failed');return output;},hash:async()=> 'hash',upload:async(p,f,d)=>{calls.push(['upload',p]);return p.endsWith('/browser')?{latest:'a',attempts:{a:candidate}}:{id:'s',inputSha256:'hash'};},request:async(m,p,d)=>{calls.push([m,p,d]);return m==='GET'?{status:'staged',attempts:{}}:{name:'scan.pdf',fileId:1,reviewRequired:true};}};
 w.PFScanOcr={browser:()=>create(deps)};
 for(const name of ['pf-pdfbuild','pf-scan'])w.eval(fs.readFileSync(path.join(base,'js/'+name+'.js'),'utf8'));
 w.PFScan.App.prototype.startCamera=()=>{};w.PFScan.App.prototype.registerSW=()=>{};
 const app=w.PFScan.boot();
 // A valid JPEG header suffices for DOM wiring; full JPEG decoding/OCR is tested in ocr-real.test.js.
 const jpeg=new Uint8Array([255,216,255,192,0,17,8,0,10,0,10,3,1,17,0,2,17,0,3,17,0,255,217]);
 app.pages=[{id:'p1',jpeg,thumb:'data:image/png;base64,',job:null}];app.openReview();
 const button=text=>[...w.document.querySelectorAll('button')].find(x=>x.textContent===text);
 return {dom,w,app,calls,button,output};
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
 console.log('OK: scanner DOM: recognition, per-page text review, confirmed save, partial acknowledgement, back, worker failure, disabled/unsupported, page limit');
})().catch(e=>{console.error(e);process.exitCode=1;});
