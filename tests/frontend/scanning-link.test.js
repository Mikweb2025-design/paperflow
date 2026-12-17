'use strict';
/* Settings card renders the configured phone address and never QR-encodes loopback/HTTP. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
(async()=>{
 for(const [origin,configured,wantQr] of [
  ['http://127.0.0.1:18088','https://192.0.2.23:18443/apps/paperflow/scan',true],
  ['http://127.0.0.1:18088',null,false],
  ['http://192.0.2.23',null,false],
  ['https://cloud.example.test',null,true],
 ]){
  const dom=new JSDOM('<main></main>',{url:origin,runScripts:'outside-only'}),w=dom.window;
  for(const name of ['pf-core','pf-qr'])w.eval(fs.readFileSync(path.join(__dirname,'../../js/'+name+'.js'),'utf8'));
  const PF=w.PF;PF.t=k=>k;PF.icon=()=>w.document.createElement('span');PF.modules={scanning:()=>{}};
  let calls=[]; PF.toast=()=>{}; PF.api=async(method,url,body)=>{ calls.push([method,url,body]); return method==='POST' ? {scanAuto:body.scanAuto} : {available:false,missing:['qpdf'],hint:'missing',auto:false,mode:'conservative'}; };
  w.eval(fs.readFileSync(path.join(__dirname,'../../js/pf-mega.js'),'utf8'));
  const host=w.document.querySelector('main'), state={data:{phoneScanUrl:configured,settings:{scanAuto:true}}};PF.views.scanning(host,{S:state,section:()=>w.document.createElement('header'),fail:e=>{throw e;}});
  await new Promise(r=>setImmediate(r));
  const mode=host.querySelector('select[aria-label="sc_capture_default"]');
  assert.equal(mode.value,'auto'); mode.value='manual'; mode.dispatchEvent(new w.Event('change')); await new Promise(r=>setImmediate(r));
  assert.equal(calls.find(x=>x[0]==='POST')[2].scanAuto,false); assert.equal(state.data.settings.scanAuto,false);
  assert.equal(!!host.querySelector('.pf-scan-qr svg'),wantQr);
  const expected=configured||origin+'/apps/paperflow/scan';assert.equal(host.querySelector('.pf-scan-address').textContent,expected);
  assert.equal(host.querySelector('a[target="_blank"]').href,expected);
  if(configured)assert(!host.textContent.includes('sc_phone_local'));
  dom.window.close();
 }
 console.log('OK: scanning settings QR uses configured HTTPS, hides unusable loopback/HTTP links');
})().catch(e=>{console.error(e);process.exitCode=1;});
