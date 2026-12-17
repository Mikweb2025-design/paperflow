'use strict';
/* Render merged settings with actual module registry and both upstream and OCR translations. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
(async()=>{
 for(const language of ['en','de','it']){
  const dom=new JSDOM('<main></main>',{url:'https://cloud.example.test/apps/paperflow/',runScripts:'outside-only'}),w=dom.window;
  for(const name of ['pf-i18n','pf-i18n-050','pf-core','pf-qr','pf-modules','pf-module-browser-ocr','pf-mega'])w.eval(fs.readFileSync(path.join(__dirname,'../../js/'+name+'.js'),'utf8'));
  const PF=w.PF;PF.lang=language;PF.icon=()=>w.document.createElement('span');PF.browserOcr={status:()=>({state:'unchecked'}),support:()=>({supported:true})};
  PF.modules.configure([{id:'browser_ocr',available:true,enabled:true,selected:true}]);
  PF.api=async(method,url)=>url.startsWith('/api/ocr/')?{server:{pdf:false,image:false}}:{available:false,missing:['qpdf'],hint:'missing',auto:false,mode:'conservative'};
  const host=w.document.querySelector('main');PF.views.scanning(host,{S:{data:{settings:{scanAuto:true}}},section:()=>w.document.createElement('header'),fail:e=>{throw e;}});await new Promise(r=>setImmediate(r));
  assert(host.querySelector('.pf-browser-card'),'browser controls preserved');assert(host.querySelector('.pf-viewercheck'),'upstream viewer check preserved');assert(host.querySelector('.pf-scan-qr svg'),'dynamic phone QR preserved');
  assert(host.textContent.includes(PF.t('vc_title')));assert(host.textContent.includes(PF.t('module_browser_ocr')));assert.notEqual(PF.t('vc_title'),'vc_title');
  assert.notEqual(PF.t('sc_capture_default'),'sc_capture_default'); assert.notEqual(PF.t('ex_title'),'ex_title');dom.window.close();
 }
 console.log('OK: merged Scan settings retain browser controls, viewer check, QR and translations in EN/DE/IT');
})().catch(e=>{console.error(e);process.exitCode=1;});
