'use strict';
const assert = require('node:assert/strict'), P = require('../../js/pf-ocr-policy.js');
for(const blank of [false,true]) for(const force of [false,true]) for(const text of ['', 'Page 1']) for(const hasImage of [false,true]) for(const hasHiddenText of [false,true]) {
 const page={blank,text,hasImage,hasHiddenText};assert.equal(P.needsOcr(page,force),!blank&&(force||!text||hasImage));
}
assert.deepEqual(P.assess([{text:'ONE 123'}],[{text:'ONE 123',blank:false}],[1]),{status:'succeeded',warnings:[],autoAccept:true});
assert.deepEqual(P.assess([{text:'ONE 123'}],[],[1]).warnings,['page_count','empty_page_1','text_changed_1']);
assert.equal(P.assess([{text:''}],[{text:'',blank:true}],[1]).autoAccept,true);
assert.equal(P.assess([{text:''}],[{}],[1]).autoAccept,false);
assert.equal(P.assess([{text:'one'}],[{text:'one'}],[]).autoAccept,true);
for(const server of [false,true]) for(const browser of [false,true]){
 const cap={server:{pdf:server,image:!server,maxPages:20,maxBytes:10},browser:{available:browser,maxPages:5,maxBytes:10}};
 for(const pdf of [false,true])for(const count of [1,6,21])for(const bytes of [1,11]){
  const a=P.choices(cap,pdf,count,bytes);
  assert.equal(a.server,(pdf?server:!server)&&count<=20&&bytes<=10);assert.equal(a.browser,browser&&count<=5&&bytes<=10);
 }
 const a={server,browser};for(const mode of ['auto','compare','server','browser']) assert.equal(P.first(mode,a),mode==='server'?(server?'server':null):mode==='browser'?(browser?'browser':null):server?'server':browser?'browser':null);
}
for(const mode of ['auto','server','browser','compare'])for(const attempts of [1,2])for(const source of ['server','browser'])for(const status of ['succeeded','failed'])for(const autoAccept of [false,true]){
 assert.equal(P.autoAccept({source,status,autoAccept},{mode,attempts}),mode==='auto'&&attempts===1&&source==='server'&&status==='succeeded'&&autoAccept);
}
const diff=P.diff('same 119.00','same 119.01');assert(diff.left.some(t=>t.text==='119.00'&&t.changed));assert(diff.right.some(t=>t.text==='same'&&!t.changed));
console.log('OK: exhaustive OCR policy combinations, assessment, preference, limits, auto-accept and diff');

assert.deepEqual(P.assess([{text:'x',uncertainCoverage:true}],[{text:'x'}],[1]).warnings,['coverage_uncertain_1']);
