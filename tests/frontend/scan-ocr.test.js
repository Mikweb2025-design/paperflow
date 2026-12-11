'use strict';
/* Scanner workflow boundaries: no upload before review; uncertain writes retain their identity. */
const assert = require('node:assert/strict');
const {create} = require('../../js/pf-scan-ocr.js');
let scenarios = 0;
function setup(opts = {}) {
 const calls = [], original = new File(['capture'], 'scan.pdf', {type:'application/pdf'});
 const candidate = {id:'browser1',source:'browser',status:opts.partial?'needs_review':'succeeded',pages:[{text:'Invoice 119.00'}]};
 const state = {status:'staged', attempts:{}};
 const receipt = {name:'scan.pdf',fileId:1,originalFileId:2,reviewRequired:true};
 const output = {file:new File(['searchable'], 'scan.pdf', {type:'application/pdf'}),status:'succeeded',pages:[{page:1,text:'Invoice 119.00'}]};
 const deps = {
  recognize:async(file, options)=>{calls.push(['recognize', file, options]);return output;},
  hash:async()=>opts.badHash?'wrong':'hash',
  upload:async(path,file,data)=>{
   calls.push(['upload',path,file,data]);
   if(path==='/api/ocr/imports') return {id:'stage1',inputSha256:'hash'};
   state.attempts.browser1 = candidate;
   if(opts.lostCandidate){opts.lostCandidate=false;throw new Error('network');}
   return {...state, latest:'browser1'};
  },
  request:async(method,path,body)=>{
   calls.push([method,path,body]);
   if(method==='GET') return state;
   if(path.endsWith('/accept')) {
    state.status='accepted';state.receipt=receipt;
    if(opts.lostAccept){opts.lostAccept=false;throw new Error('network');}
    return receipt;
   }
   state.status='cancelled';return state;
  },
 };
 return {calls,original,output,state,candidate,receipt,deps,flow:create(deps)};
}
const rejects = (fn,code)=>assert.rejects(fn,e=>e.code===code || e.message===code || e.name===code);
(async()=>{
 let x=setup();await rejects(()=>x.flow.commit({confirmed:true}),'recognize_first');scenarios++;
 await x.flow.recognize(x.original,{language:'eng'});assert.equal(x.calls.length,1);
 await rejects(()=>x.flow.commit({}),'confirmation_required');assert.equal(x.calls.length,1);scenarios++;
 assert.deepEqual(await x.flow.commit({confirmed:true}),x.receipt);
 const count=x.calls.length;assert.equal(await x.flow.commit({confirmed:true}),x.receipt);assert.equal(x.calls.length,count);
 const posts=x.calls.filter(c=>c[0]==='POST');assert.equal(posts.length,1);assert.deepEqual(posts[0][2],{attempt:'browser1',confirmed:true,reviewRequired:true});
 assert.equal(x.calls.filter(c=>c[0]==='upload')[0][2],x.original);scenarios++;
 for(const fault of ['lostCandidate','lostAccept']){
  x=setup({[fault]:true});await x.flow.recognize(x.original);
  await rejects(()=>x.flow.commit({confirmed:true}),'network');
  assert.deepEqual(await x.flow.commit({confirmed:true}),x.receipt);
  assert.equal(x.calls.filter(c=>c[0]==='upload'&&c[1]==='/api/ocr/imports').length,1);
  assert.equal(x.calls.filter(c=>c[0]==='upload'&&c[1].endsWith('/browser')).length,1);
  assert.equal(x.calls.filter(c=>c[0]==='POST'&&c[1].endsWith('/accept')).length,1);scenarios++;
 }
 x=setup({partial:true});await x.flow.recognize(x.original);
 await rejects(()=>x.flow.commit({confirmed:true}),'server_review_required');assert.equal(x.flow.result().serverReview,x.candidate);
 assert.equal(x.calls.filter(c=>c[0]==='POST').length,0);
 await x.flow.commit({confirmed:true,allowPartial:true});scenarios++;
 x=setup();x.output.pages[0].text='';await x.flow.recognize(x.original);
 assert.equal(x.flow.result().status,'needs_review');assert(x.flow.result().warnings.includes('empty_document'));
 await rejects(()=>x.flow.commit({confirmed:true}),'partial_confirmation_required');assert.equal(x.calls.length,1);scenarios++;
 x=setup({badHash:true});await x.flow.recognize(x.original);
 await rejects(()=>x.flow.commit({confirmed:true}),'input_mismatch');assert.equal(x.calls.filter(c=>c[0]==='GET').length,0);scenarios++;
 for(const change of [o=>o.pages=[],o=>o.pages=Array(6).fill({text:'x'}),o=>o.file={size:52428801}]){
  x=setup();change(x.output);await rejects(()=>x.flow.recognize(x.original),'invalid_result');assert.equal(x.flow.result(),null);scenarios++;
 }
 x=setup();await rejects(()=>x.flow.recognize({size:52428801}),'too_big');assert.equal(x.calls.length,0);scenarios++;
 x=setup();const c=new AbortController();c.abort();await rejects(()=>x.flow.recognize(x.original,{signal:c.signal}),'AbortError');assert.equal(x.calls.length,0);scenarios++;
 x=setup();x.deps.recognize=async()=>{throw new Error('worker_failed');};await rejects(()=>x.flow.recognize(x.original),'worker_failed');await rejects(()=>x.flow.commit({confirmed:true}),'recognize_first');assert.equal(x.calls.length,0);scenarios++;
 x=setup();const during=new AbortController();x.deps.recognize=async()=>{during.abort();return x.output;};await rejects(()=>x.flow.recognize(x.original,{signal:during.signal}),'AbortError');assert.equal(x.flow.result(),null);scenarios++;
 x=setup({partial:true});await x.flow.recognize(x.original);await rejects(()=>x.flow.commit({confirmed:true}),'server_review_required');
 await rejects(()=>x.flow.recognize(x.original),'cancel_previous_first');await x.flow.cancel();assert.equal(x.state.status,'cancelled');assert.equal(x.flow.result(),null);scenarios++;
 x=setup();await x.flow.recognize(x.original);await x.flow.cancel();assert.equal(x.calls.length,1);assert.equal(x.flow.result(),null);scenarios++;
 x=setup();x.candidate.status='failed';await x.flow.recognize(x.original);await rejects(()=>x.flow.commit({confirmed:true}),'invalid_candidate');assert.equal(x.calls.filter(c=>c[0]==='POST').length,0);scenarios++;
 x=setup();let release;x.deps.recognize=()=>new Promise(r=>release=r);const running=x.flow.recognize(x.original);
 await rejects(()=>x.flow.recognize(x.original),'busy');await rejects(()=>x.flow.cancel(),'busy');release(x.output);await running;scenarios++;
 x=setup();await x.flow.recognize(x.original);const stop=new AbortController();stop.abort();await rejects(()=>x.flow.commit({confirmed:true,signal:stop.signal}),'AbortError');assert.equal(x.calls.length,1);scenarios++;
 x=setup();x.output.pages=[{page:1,text:'',blank:true},{page:2,text:'Invoice'}];await x.flow.recognize(x.original);await x.flow.commit({confirmed:true});assert.equal(x.calls.filter(c=>c[0]==='upload')[1][3].blankPages,'[1]');scenarios++;
 x=setup();await x.flow.recognize(x.original);const upload=x.deps.upload;let proceed;x.deps.upload=async(...args)=>{await new Promise(r=>proceed=r);return upload(...args);};const saving=x.flow.commit({confirmed:true});await rejects(()=>x.flow.commit({confirmed:true}),'busy');const resume=proceed;x.deps.upload=upload;resume();await saving;scenarios++;
 // Exercise the browser adapter itself: permissions, real-probe wiring, cancellation and subdirectory URLs.
 const vm=require('node:vm'),fs=require('node:fs');
 for(const mode of ['normal','ready','disabled','unsupported','probe_failed','cancel_probe']){
  const trace=[],ac=new AbortController();let language;
  const PF={modules:{refresh:async()=>trace.push('permissions'),enabled:()=>mode!=='disabled'},browserOcr:{support:()=>({supported:mode!=='unsupported'}),status:()=>({state:mode==='ready'?'ready':'unchecked'}),check:async(lang,run)=>{language=lang;return run();}},imports:{createOcrProcessor:()=>({process:async(file,opts)=>{trace.push(opts.operation||'document');assert.equal(opts.signal,ac.signal);if(opts.operation==='probe'){if(mode==='probe_failed')throw Error('probe_failed');if(mode==='cancel_probe')ac.abort();return {verified:true};}return setup().output;}})}};
  PF.api=async(method)=>method==='GET'?{status:'staged',attempts:{}}:{name:'scan.pdf'};PF.imports.originalHash=async()=> 'hash';PF.imports.form=async path=>path.endsWith('/browser')?{latest:'a',attempts:{a:{id:'a',source:'browser',status:'succeeded'}}}:{id:'s',inputSha256:'hash'};
  const window={PF,performance,crypto:globalThis.crypto},document={getElementById:()=>({dataset:{app:'/nextcloud/index.php/apps/paperflow/',lang:'de',requesttoken:'csrf'}})};
  vm.runInNewContext(fs.readFileSync(require.resolve('../../js/pf-scan-ocr.js'),'utf8'),{window,document,performance,DOMException},{filename:require.resolve('../../js/pf-scan-ocr.js')});
  assert.equal(PF.url('/api/ocr/imports'),'/nextcloud/index.php/apps/paperflow/api/ocr/imports');assert.equal(PF.token(),'csrf');
  const flow=window.PFScanOcr.browser(),run=()=>flow.recognize(setup().original,{language:'eng',signal:ac.signal});
  if(['normal','ready'].includes(mode)){await run();await flow.commit({confirmed:true});assert.equal(trace.at(-1),'document');if(mode==='normal'){assert.equal(language,'eng');assert(trace.includes('probe'));}else assert(!trace.includes('probe'));}
  else {await assert.rejects(run, e=>e.message===(mode==='disabled'?'browser_disabled':mode==='unsupported'?'browser_unsupported':mode==='probe_failed'?'probe_failed':'Cancelled'));assert(!trace.includes('document'));}
  scenarios++;
 }
 console.log('OK: '+scenarios+' scanner OCR workflow scenarios');
})().catch(e=>{console.error(e);process.exitCode=1;});
