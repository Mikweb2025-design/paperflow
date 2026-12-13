/* SPDX-License-Identifier: AGPL-3.0-or-later: public setup artifacts, no login data. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),QR=require('../../js/pf-qr.js');
const [scanner,setup,out]=process.argv.slice(2);
for(const [name,url] of [['scanner',scanner],['certificate-setup',setup]]){
 const parsed=new URL(url);if(parsed.username||parsed.password||parsed.search||parsed.hash)throw Error('unsafe_url');
 fs.writeFileSync(path.join(out,name+'-qr.svg'),QR.toSvg(QR.encode(url,'M'),8,4,'#000','#fff','Paperflow '+name));
}
