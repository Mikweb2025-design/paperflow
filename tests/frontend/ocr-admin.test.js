'use strict';
/* Load the actual admin screen and verify central OCR choices survive its existing Save workflow. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 for(const [lang,imageReady,pdfReady,allowed] of [['en',true,true,true],['de',false,false,true],['it',true,false,false]]){
  const dom=new JSDOM('<html lang="'+lang+'"><body><div id="pf-admin"></div></body></html>',{runScripts:'outside-only',url:'https://cloud.example.test/settings/admin/paperflow'}),w=dom.window,calls=[];
  w.OC={generateUrl:p=>p,requestToken:'test'};
  const config={ocr_import_mode:'browser',module_browser_ocr:allowed?'1':'0',ocr:allowed?'1':'0',max_mb:'40',max_pages:'20',upload_max_mb:'40',upload_max_pages:'20'};
  const tools={serverOcr:{imageReady,pdfReady},tools:{},hints:{},langs:imageReady?['deu','eng','osd']:[],missingLangs:[],browserOcrLanguages:['deu','eng']};
  w.fetch=async(url,opts)=>{calls.push([url,opts]);return {ok:true,json:async()=>url.endsWith('/admin/tools')?tools:{config}};};
  for(const name of ['pf-i18n','pf-admin'])w.eval(fs.readFileSync(path.join(__dirname,'../../js/'+name+'.js'),'utf8'));
  await tick();const host=w.document.querySelector('#pf-admin');
  const box=host.querySelector('.pf-admin-ocr');
  assert.equal(host.querySelectorAll('.pf-admin-ocr').length,1);
  assert.equal(box.querySelector('h3').textContent,w.PFStrings[lang].ocr_settings_title);
  assert(!host.querySelector('#pf-a-module_browser_ocr,#pf-a-searchable_pdf'));
  assert.equal(box.querySelector('details').open,false);
  const limits=box.querySelector('.pf-admin-ocr-limits');
  assert.equal(limits.open,false);
  assert.equal(limits.querySelector('#pf-a-max_mb').value,'40');
  assert.equal(limits.querySelector('#pf-a-max_pages').value,'20');

  assert.equal(limits.querySelectorAll('fieldset').length,2);
  assert.equal(limits.querySelector('#pf-a-upload_max_mb').value,'40');
  assert.equal(limits.querySelector('#pf-a-upload_max_pages').value,'20');
  assert.match(box.querySelector('.pf-admin-browser-languages').textContent,/· .+, .+/);
  assert(!box.querySelector('.pf-admin-server-languages').textContent.includes('OSD'));
  assert.equal(Boolean(box.querySelector('.pf-admin-ocr-osd')),imageReady);
  limits.querySelector('#pf-a-upload_max_mb').value='35';
  limits.querySelector('#pf-a-upload_max_pages').value='12';
  const mode=box.querySelector('#pf-a-ocr_import_mode');
  const language=box.querySelector('#pf-a-ocr_browser_language');
  const toggle=box.querySelector('#pf-a-ocr');
  const status=box.querySelector('.pf-sc-status');
  const change=el=>el.dispatchEvent(new w.Event('change'));
  const save=async()=>{
   host.querySelector('.pf-actions button').click();await tick();
   const post=calls.at(-1);assert.equal(post[0],'/apps/paperflow/admin/config');assert.equal(post[1].headers.requesttoken,'test');
   return JSON.parse(post[1].body);
  };
  assert.deepEqual(Array.from(language.options,option=>option.value),['deu+eng','deu','eng']);
  assert.deepEqual(Array.from(mode.options,option=>option.value),['none','browser','server']);
  assert.equal(mode.value,allowed?'browser':'none');
  assert.equal(language.closest('label').hidden,!allowed);
  assert.equal(mode.options[2].disabled,!(allowed&&imageReady));
  assert.equal(status.classList.contains('on'),allowed&&imageReady);

  assert.equal(Boolean(toggle),imageReady);
  if(imageReady){
   toggle.checked=true;change(toggle);
   assert.equal(mode.options[2].disabled,false);
   mode.value='server';change(mode);
   assert(language.closest('label').hidden);
   assert.equal((await save()).ocr_import_mode,'server');
   toggle.checked=false;change(toggle);
   assert.equal(mode.value,'none');
   assert(mode.options[2].disabled);
   const disabled=await save();
   assert.equal(disabled.ocr_import_mode,'none');assert.equal(disabled.ocr,'0');
   assert(!('module_browser_ocr' in disabled));
  }
  mode.value='browser';change(mode);
  assert(!language.closest('label').hidden);
  assert.equal(language.value,'deu+eng');
  const browser=await save();
  assert.equal(browser.ocr_import_mode,'browser');
  assert.equal(browser.module_browser_ocr,'1');
  assert.equal(browser.ocr_browser_language,'deu+eng');
  assert(!('searchable_pdf' in browser));
  assert.equal(browser.max_mb,'40');
  assert.equal(browser.max_pages,'20');
  assert.equal(browser.upload_max_mb,'35');
  assert.equal(browser.upload_max_pages,'12');
  if(!imageReady)assert(!('ocr' in browser));
  dom.window.close();
 }
 console.log('OK: one OCR admin card, tool readiness, server switch, browser selection and save payloads');
})().catch(error=>{console.error(error);process.exitCode=1;});
