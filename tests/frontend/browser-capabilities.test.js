'use strict';
const assert = require('node:assert/strict'), {support,create} = require('../../js/pf-browser-capabilities.js');
const env = () => ({isSecureContext:true,WebAssembly:{},Worker:class{},File:class{},Blob:class{},AbortController:class{},createImageBitmap:()=>{},crypto:{subtle:{},randomUUID:()=>''},document:{createElement:()=>({getContext:()=>({}),toBlob:()=>{}})}});
(async()=>{
 assert(support(env()).supported);
 for(const name of ['WebAssembly','Worker','File','Blob','AbortController','createImageBitmap']){const e=env();delete e[name];assert(!support(e).supported);assert(support(e).missing.includes(name));}
 const insecure=env();insecure.isSecureContext=false;assert(!support(insecure).supported);
 const crypto=env();delete crypto.crypto.randomUUID;assert(!support(crypto).supported);delete crypto.crypto;assert(!support(crypto).supported);
 const canvas=env();canvas.document.createElement=()=>{throw Error('blocked');};assert(!support(canvas).supported);
 const noContext=env();noContext.document.createElement=()=>({getContext:()=>null});assert(!support(noContext).supported);
 let now=0,calls=0;const b=create(env(),()=>now);assert.equal(b.status('deu').state,'unchecked');
 let release;const a=b.check('deu',()=>{calls++;return new Promise(r=>release=r);});const same=b.check('deu',()=>{throw Error('duplicate');});assert.equal(a,same);assert.equal(b.status('deu').state,'checking');
 await Promise.resolve();release({verified:true});await a;assert.equal(calls,1);assert.equal(b.status('deu').state,'ready');assert.equal(b.status('eng').state,'unchecked');
 now=600001;assert.equal(b.status('deu').state,'unchecked');
 await assert.rejects(b.check('deu',()=>Promise.reject(Error('worker failed'))));assert.equal(b.status('deu').state,'failed');
 await assert.rejects(b.check('deu',()=>({verified:false})));assert.equal(b.status('deu').state,'failed');
 await b.check('deu',()=>({verified:true}));assert.equal(b.status('deu').state,'ready');
 assert.equal(b.status('deu+eng').state,'unchecked');
 await b.check('deu+eng',()=>({verified:true}));
 assert.equal(b.status('deu+eng').state,'ready');
 assert.equal(b.status('eng').state,'unchecked');
 await assert.rejects(b.check('ita',()=>({verified:true})),/language/);
 const unsupported=create(insecure);assert.equal(unsupported.status('deu').state,'unsupported');await assert.rejects(unsupported.check('deu',()=>{throw Error('must not run');}),/unsupported/);
 assert.equal(create(env()).status('deu').state,'unchecked');
 console.log('OK: browser prerequisites, concurrent probes, per-language status, expiry, failure and retry');
})().catch(e=>{console.error(e);process.exitCode=1;});
