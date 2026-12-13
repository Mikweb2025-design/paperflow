'use strict';
// SPDX-License-Identifier: AGPL-3.0-or-later
const { createCanvas } = require('@napi-rs/canvas');
const { PDFDocument } = require('pdf-lib');

// A letter-like synthetic scan with enough text for OSD and a coloured reference mark.
function scan(degrees) {
  const page = createCanvas(1000, 1300), ctx = page.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, page.width, page.height);
  ctx.fillStyle = '#d90000';
  ctx.fillRect(16, 16, 24, 24);
  ctx.fillStyle = 'black';
  ctx.font = '30px sans-serif';
  ctx.fillText('PAPERFLOW ORIENTATION 12345', 50, 80);
  for (let line = 1; line <= 23; line++) {
    ctx.fillText('The correct orientation makes this document easy to read.', 50, 80 + line * 47);
  }
  const sideways = degrees % 180 !== 0;
  const rotated = createCanvas(sideways ? page.height : page.width, sideways ? page.width : page.height);
  const target = rotated.getContext('2d');
  target.translate(rotated.width / 2, rotated.height / 2);
  target.rotate(degrees * Math.PI / 180);
  target.drawImage(page, -page.width / 2, -page.height / 2);
  return rotated;
}

async function scannedPdf(angles) {
  const pdf = await PDFDocument.create();
  for (const degrees of angles) {
    const canvas = scan(degrees);
    const image = await pdf.embedPng(canvas.toBuffer('image/png'));
    const width = canvas.width * 72 / 180, height = canvas.height * 72 / 180;
    pdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
  }
  return Buffer.from(await pdf.save());
}

module.exports = { scan, scannedPdf };
