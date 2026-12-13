'use strict';
/* Decode the app's actual QR SVG independently; never put credentials or tokens into it. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const QR=require('../../js/pf-qr.js'),decode=require('jsqr'),{createCanvas,loadImage}=require('@napi-rs/canvas');
(async()=>{
 const configured=process.env.PF_PHONE_SCANNER_URL||'https://192.0.2.23:18443/apps/paperflow/scan';
 for(const [name,url] of [['scanner',configured],['certificate-setup',new URL(configured).origin.replace('https:','http:').replace(':18443',':18091')+'/']]){
  const svg=QR.toSvg(QR.encode(url,'M'),8,4,'#000','#fff','Paperflow '+name);
  const img=await loadImage(Buffer.from(svg)),canvas=createCanvas(img.width,img.height),ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
  const result=decode(ctx.getImageData(0,0,img.width,img.height).data,img.width,img.height);
  assert(result);assert.equal(result.data,url);assert(!new URL(result.data).username);assert(!new URL(result.data).search);
  if(process.env.PF_PHONE_QR_DIR){await fs.mkdir(process.env.PF_PHONE_QR_DIR,{recursive:true});await fs.writeFile(path.join(process.env.PF_PHONE_QR_DIR,name+'-qr.png'),canvas.toBuffer('image/png'));}
 }
 console.log('OK: both phone QR codes decoded independently, exact URLs, no embedded credentials');
})().catch(e=>{console.error(e);process.exitCode=1;});
