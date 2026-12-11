'use strict';
/* Behaviour checks: registry extension, sequential review/cancel, errors and non-overwriting DAV. */
const assert = require('node:assert/strict');
const M = require('../../js/pf-modules.js'), I = require('../../js/pf-import.js'), U = require('../../js/pf-upload.js');
const N = require('../../js/pf-nav.js'), E = require('../../js/pf-ocr-engine.js');
(async () => {
  const hashFile=new File(['paperflow'],'hash.pdf');
  assert.equal(await I.originalHash(hashFile,null),null);assert.equal(await I.originalHash(hashFile,{}),null);
  assert.equal(await I.originalHash(hashFile,require('node:crypto').webcrypto),require('node:crypto').createHash('sha256').update('paperflow').digest('hex'));
  const registry = M.createRegistry(); let mounted = false;
  registry.register('example', { mount: () => { mounted = true; }, createProcessor: () => 42 });
  registry.configure([{ id: 'example', enabled: false }]);
  assert.equal(registry.mount('example', {}, {}), false); assert.throws(() => registry.processor('example'));
  registry.configure([{ id: 'example', enabled: true }]);
  assert.equal(registry.navigation()[0].id, 'example'); registry.mount('example', {}, {}); assert(mounted);
  assert.equal(registry.processor('example'), 42); assert.throws(() => registry.register('example', {}));
  assert.equal(N.resolveHash('#modules/example').arg, 'example'); assert.equal(N.tabFor(N.resolveHash('#modules/example')), 'settings');
  assert.equal(N.resolveHash('#modules/browser_ocr').canonical, 'settings/scanning');
  assert.equal(N.resolveHash('#modules/../evil').page, 'inbox'); assert.equal(N.resolveHash('#settings/extensions').sub, 'scanning');
  const source = {}, event = { origin: 'https://local', source, data: { channel: 'paperflow-ocr', id: '12345678' } };
  assert(I.acceptMessage(event, 'https://local', source, '12345678'));
  for (const bad of [{ origin: 'https://evil' }, { source: {} }, { data: { channel: 'other', id: '12345678' } }, { data: { channel: 'paperflow-ocr', id: 'stale' } }]) {
    assert(!I.acceptMessage(Object.assign({}, event, bad), 'https://local', source, '12345678'));
  }
  const a = { name: 'a.pdf' }, b = { name: 'b.png' }, c = { name: 'c.heic' }, calls = [];
  let ctrl = new AbortController();
  const options = { signal: ctrl.signal, ocr: true, status: () => {},
    process: async f => { calls.push('process:' + f.name); return { file: { name: f.name + '-ocr.pdf' }, ocrApplied: true }; },
    review: async f => { calls.push('review:' + f.name); return true; },
    upload: async f => { calls.push('upload:' + f.name); return f.name; }, error: async () => 'skip' };
  const result = await I.run([a, b, c], options);
  assert.equal(result.uploaded.length, 3);
  assert.deepEqual(calls, ['process:a.pdf', 'review:a.pdf', 'upload:a.pdf-ocr.pdf', 'process:b.png', 'review:b.png', 'upload:b.png-ocr.pdf', 'upload:c.heic']);
  calls.length = 0;
  await I.run([a], Object.assign({}, options, { ocr: false })); assert.deepEqual(calls, ['upload:a.pdf']);
  calls.length = 0;
  await I.run([a], Object.assign({}, options, { process: async f => ({ file: f, ocrApplied: false, warnings: ['has_text'] }) })); assert.deepEqual(calls, ['upload:a.pdf']);
  calls.length = 0;
  await I.run([a], Object.assign({}, options, { review: async () => false })); assert.deepEqual(calls, ['process:a.pdf']);
  calls.length = 0;
  await I.run([a], Object.assign({}, options, { process: async () => { throw Error('ocr'); }, error: async () => 'original' })); assert.deepEqual(calls, ['upload:a.pdf']);
  let attempt = 0;
  assert.equal((await I.run([a], Object.assign({}, options, { process: async f => { if (!attempt++) { throw Error('transient'); } return { file: f }; }, error: async () => 'retry' }))).uploaded.length, 1);
  ctrl = new AbortController(); calls.length = 0;
  const cancelled = await I.run([a, b], Object.assign({}, options, { signal: ctrl.signal, upload: async f => { ctrl.abort(); return f.name; } }));
  assert(cancelled.cancelled); assert.equal(cancelled.uploaded.length, 1); assert(!calls.includes('process:b.png'));
  ctrl = new AbortController(); calls.length = 0;
  const stopped = await I.run([a, b], Object.assign({}, options, { signal: ctrl.signal, review: async () => { ctrl.abort(); return true; } }));
  assert.equal(stopped.uploaded.length, 0); assert.deepEqual(calls, ['process:a.pdf']);
  let processed = 0, transferred = 0, reviewedOnce = 0;
  const staged = {file:a,ocrApplied:true,staged:{id:'session',attempt:'candidate'}};
  const retried = await I.run([a],Object.assign({},options,{signal:new AbortController().signal,
    process:async()=>{processed++;return staged;},review:async()=>{reviewedOnce++;return true;},
    upload:async(file,result)=>{assert.equal(result,staged);if(!transferred++)throw Error('network');return 'receipt';},
    error:async(file,error,context)=>{assert.equal(context.phase,'uploading');assert.equal(context.staged,staged.staged);return 'retry';}}));
  assert.equal(retried.uploaded.length,1);assert.equal(processed,1);assert.equal(reviewedOnce,1);assert.equal(transferred,2);
  const requests = [], statuses = [409, 201, 201, 412, 201];
  const name = await U.send('/dav/u', 'Paperflow/Inbox', { name: 'scan.pdf' }, null, { request: async (method, url) => { requests.push([method, url]); return statuses.shift(); } });
  assert.equal(name, 'scan (2).pdf'); assert.equal(requests[4][1], '/dav/u/Paperflow/Inbox/scan%20(2).pdf');
  const headers = [];
  globalThis.XMLHttpRequest = class {
    constructor() { this.upload = {}; this.headers = {}; headers.push(this.headers); }
    open(method, url) { this.method = method; this.url = url; }
    setRequestHeader(key, value) { this.headers[key] = value; }
    send() { this.status = headers.length === 1 ? 412 : 201; queueMicrotask(() => this.onload()); }
  };
  assert.equal(await U.send('/dav/u', 'Inbox', { name: 'same.pdf', type: 'application/pdf' }, null, { token: 'test-token' }), 'same (2).pdf');
  assert.equal(headers.length, 2);
  for (const header of headers) { assert.equal(header['If-None-Match'], '*'); assert.equal(header.requesttoken, 'test-token'); assert.equal(header['Content-Type'], 'application/pdf'); }
  assert.equal(U.candidate('name.with.dots.pdf', 2), 'name.with.dots (3).pdf');
  await assert.rejects(U.send('/dav', '', a, null, { request: async () => 412 }), /412/);
  await assert.rejects(U.send('/dav', '', { name: '../bad' }), /invalid_filename/);
  await assert.rejects(U.send('/dav', '', a, null, { request: async () => 403 }), /403/);
  ctrl.abort(); await assert.rejects(U.send('/dav', '', a, null, { signal: ctrl.signal }), { name: 'AbortError' });
  assert.equal(E.validate({ name: 'x.pdf', size: 50 * 1024 * 1024 + 1 }), 'too_big');
  assert.equal(E.validate({ name: 'x.pdf', size: 50 * 1024 * 1024 }), null);
  assert.equal(E.validate({ name: 'x.heic', size: 10 }), 'unsupported');
  assert.equal(E.validate({ name: 'x.png', size: 0 }), 'invalid');
  console.log('OK: modules, import ordering/review/errors/cancel, bridge origin isolation and DAV collisions');
})().catch(error => { console.error(error); process.exitCode = 1; });
