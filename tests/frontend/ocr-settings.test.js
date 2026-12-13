'use strict';
/* Exercise the actual settings/import DOM: state colours, central methods, unavailable engines and uploads. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const tick=()=>new Promise(r=>setImmediate(r));
function setup({server=true,browser=true,allowed=true,supported=true,state='unchecked',mode='browser',lang='en',language='deu+eng',images=server,adminOff=false,languageMissing=false,requestFails=false}={}){
 const dom=new JSDOM('<main></main>',{url:'https://cloud.example.test/apps/paperflow/',runScripts:'outside-only'}),w=dom.window;
 for(const name of ['pf-i18n','pf-core','pf-modules','pf-module-browser-ocr','pf-ocr-policy','pf-import'])w.eval(fs.readFileSync(path.join(__dirname,'../../js/'+name+'.js'),'utf8'));
 const PF=w.PF,trace=[],states={[language]:state};PF.lang=lang;PF.toast=()=>{};PF.icon=()=>w.document.createElement('span');PF.url=p=>p;
 const cap={importMode:mode||'browser',server:{pdf:server,image:images,maxPages:20,maxBytes:40*1024*1024,reason:adminOff?'admin_disabled':null,missingTools:server||languageMissing?[]:images?['pdftoppm']:['tesseract','pdftotext','pdftoppm','ocrmypdf_or_qpdf'],languageDataMissing:languageMissing},browser:{available:browser&&allowed,language,maxPages:20,maxBytes:40*1024*1024}};
 PF.modules.configure([{id:'browser_ocr',available:allowed,enabled:browser&&allowed,selected:browser}]);
 let releaseProbe;
 PF.browserOcr={support:()=>({supported}),status:language=>({state:states[language]}),ensure:(language,retry)=>{trace.push(['probe',language,retry]);states[language]='checking';return new Promise(resolve=>{releaseProbe=()=>{states[language]='ready';resolve();};});}};
 PF.api=async(method,url,body)=>{trace.push([method,url,body]);if(!requestFails&&url==='/api/ocr/capabilities?flow=direct')return structuredClone(cap);throw Error(url);};
 const errors=[],context={S:{data:{settings:{ocrImportMode:mode,ocrBrowserLanguage:language}}},pickFiles:()=>trace.push(['pick']),fail:e=>errors.push(e.message)};
 const host=w.document.querySelector('main');PF.modules.scanning(host,context);
 return {dom,w,PF,host,trace,states,context,cap,errors,release:()=>releaseProbe()};
}
function modeText(root){return root.querySelector('.pf-ocr-mode-summary b').textContent;}
function probeButton(x){return [...x.host.querySelectorAll('button')].find(b=>b.textContent===x.PF.t('browser_check'));}
(async()=>{
 for(const lang of ['en','de','it']){
  const x=setup({state:'ready',lang});await tick();const note=x.host.querySelector('.pf-browser-status');
  assert(note.matches('.pf-vc-verdict.ok'));assert.equal(note.getAttribute('role'),'status');assert(note.querySelector('b').textContent===x.PF.t('browser_check_ready'));
  assert.equal(x.host.querySelectorAll('input,select,details').length,0);
  assert.equal(x.host.querySelectorAll('button').length,1);
  assert(x.host.querySelector('.pf-server-ocr-status .pf-sc-status.on'));
  assert.equal(modeText(x.host),x.PF.t('ocr_choice_browser'));
  assert(!x.trace.some(t=>t[0]==='POST'));
  x.dom.window.close();
 }
 for(const state of ['unchecked','checking','failed','unsupported']){
  const x=setup({state});await tick();assert(!x.host.querySelector('.pf-browser-status.ok'));assert.equal(!!x.host.querySelector('.pf-browser-status.bad'),['failed','unsupported'].includes(state));x.dom.window.close();
 }
 for(const options of [{browser:false},{allowed:false}]){
  const x=setup({...options,state:'ready'});await tick();assert(!x.host.querySelector('.pf-browser-status.ok'));assert(probeButton(x).disabled);x.dom.window.close();
 }
 let x=setup({server:false});await tick();assert.equal(modeText(x.host),x.PF.t('ocr_choice_browser'));
 assert(x.host.querySelector('.pf-server-ocr-status .pf-sc-status.off'));
 assert(x.host.querySelector('.pf-note.warn').textContent.includes('tesseract, pdftotext, pdftoppm, ocrmypdf or qpdf'));
 probeButton(x).click();assert(x.trace.some(entry=>entry[0]==='probe'&&entry[1]==='deu+eng'));assert(x.host.textContent.includes(x.PF.t('browser_check_checking')));assert(!x.host.querySelector('.pf-browser-status.ok'));x.release();await tick();assert(x.host.querySelector('.pf-browser-status.ok'));x.dom.window.close();
 for(const [options,label,hint] of [
  [{images:true},'ocr_server_images_only','pdftoppm'],
  [{adminOff:true},'ocr_server_off','ocr_server_admin_off'],
  [{languageMissing:true},'ocr_server_off','ocr_server_language_missing'],
 ]){
  x=setup({server:false,...options});await tick();
  assert.equal(x.host.querySelector('.pf-sc-status.off b').textContent,x.PF.t(label));
  assert(x.host.querySelector('.pf-note.warn').textContent.includes(x.PF.t(hint)));
  if(options.adminOff)assert(!x.host.querySelector('.pf-note.warn').textContent.includes('pdftotext'));
  x.dom.window.close();
 }
 x=setup({requestFails:true});await tick();assert.equal(x.host.querySelector('.pf-server-ocr-status').textContent,x.PF.t('ocr_cap_failed'));assert(!x.host.querySelector('.pf-sc-status.on'));x.dom.window.close();
 x=setup({language:'eng'});await tick();probeButton(x).click();assert(x.trace.some(entry=>entry[0]==='probe'&&entry[1]==='eng'));x.release();await tick();x.dom.window.close();
 // The direct upload never opens a modal. Exercise the file-transfer decisions.
 for (const [mode, availableEngine, uncertainCommit] of [
   ['none', true, false], ['browser', true, false], ['browser', false, false],
   ['server', true, false], ['browser', true, true],
 ]) {
  x=setup({mode,server:availableEngine,browser:availableEngine});await tick();
  const file={name:'invoice.pdf',size:1024}, uploads=[], failures=[], statuses=[], calls=[];
  const request=x.PF.api;
  x.PF.api=async(method,url,body)=>{
   calls.push([method,url,body]);
   if(url.includes('capabilities')) {const cap=await request(method,url,body);cap.browser.language='eng';return cap;}
   if(url.endsWith('/server')) return {latest:'candidate'};
   if(url.endsWith('/accept')){
    assert.equal(body.confirmed,false);
    if(uncertainCommit) throw Error('network');
    return {name:'recognised.pdf',reviewRequired:true};
   }
   if(method==='GET') return {status:'open',attempts:{candidate:{id:'candidate',status:'needs_review'}}};
   throw Error(url);
  };
  x.PF.upload=async(dav,inbox,original)=>{uploads.push(original);return original.name;};
  x.PF.imports.originalHash=async()=> 'hash';
  x.PF.modules.refresh=async()=> {};
  x.PF.browserOcr.ensure=async language=>assert.equal(language,'eng');
  x.PF.modules.processor=()=>({process:async(input,opts)=>{
   assert.equal(input,file);assert.equal(opts.language,'eng');assert.equal(opts.force,true);
   assert.equal(opts.limits.maxPages,20);assert.equal(opts.limits.maxBytes,40*1024*1024);
   return {ocrApplied:true,file,pages:[{page:1,blank:false}]};
  }});
  x.PF.imports.form=async(url,input,body)=>{
   calls.push(['POST',url,body]);assert.equal(input,file);
   if(url.endsWith('/browser')) return {latest:'candidate',attempts:{candidate:{id:'candidate',status:'needs_review'}}};
   assert.equal(body.flow,'direct');
   return {id:'session',language:'eng',directMode:mode,inputSha256:'hash',before:{pages:1}};
  };
  const result=await x.PF.imports.direct([file],{
   ocrImportMode:mode,davRoot:'/dav',inbox:'Inbox',
   status:text=>statuses.push(text),error:(input,error)=>failures.push([input,error]),
  });
  assert.equal(statuses.at(-1),'');
  if(uncertainCommit){
   assert.equal(failures.length,1);assert.equal(uploads.length,0);assert.equal(result.uploaded.length,0);
  } else if(mode==='none'||!availableEngine){
   assert.equal(uploads[0],file);assert.equal(result.uploaded[0],file.name);
   assert.equal(result.fallback.length,mode==='none'?0:1);
   assert(!calls.some(call=>call[1].startsWith('/api/ocr/imports')));
  } else {
   assert.equal(uploads.length,0);assert.equal(failures.length,0);
   assert.equal(result.uploaded[0],'recognised.pdf');assert.equal(result.review[0],'recognised.pdf');
   assert.equal(calls.some(call=>call[1].endsWith('/server')),mode==='server');
  }
  x.dom.window.close();
 }
 x=setup({mode:'none'});await tick();
 let transfers=0,largeError;
 x.PF.upload=async()=>{transfers++;};
 const tooLarge=await x.PF.imports.direct([{name:'large.pdf',size:40*1024*1024+1}],{
  ocrImportMode:'none',status:()=>{},error:(_,error)=>{largeError=error.message;},
 });
 assert.equal(largeError,'upload_size_limit');
 assert.equal(transfers,0);
 assert.deepEqual(Array.from(tooLarge.uploaded),[]);
 x.dom.window.close();
 console.log('OK: OCR settings status, language, permissions, central read-only mode and shared import controls');
})().catch(error=>{console.error(error);process.exitCode=1;});
