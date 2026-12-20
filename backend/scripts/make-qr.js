#!/usr/bin/env node
'use strict';
// Creates printable QR codes for the seeded demo cards.
//   node --env-file=.env scripts/make-qr.js
// Output: out/qr/*.png and out/qr/index.html (open it, print it or screen-record it).
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const { buildSeed, IDS } = require('../seed/data');

async function main() {
  const base = (process.env.VERIFY_BASE_URL || '').replace(/\/$/, '');
  if (!base) throw new Error('Set VERIFY_BASE_URL (the deployed app URL) first');

  const outDir = path.join(__dirname, '..', 'out', 'qr');
  fs.mkdirSync(outDir, { recursive: true });

  const labels = {
    [IDS.collectors.ashaValid]: 'Valid card (green)',
    [IDS.collectors.ashaExpired]: 'Expired card',
    [IDS.collectors.ashaRevoked]: 'Revoked card (red)',
    [IDS.collectors.pendingOrgCard]: 'Unverified organisation (red)',
    [IDS.collectors.anbuValid]: 'Valid card, second org (green)',
  };

  const cards = [];
  for (const c of buildSeed().collectors) {
    const url = `${base}/verify/${c.collectorId}`;
    const file = `${c.collectorId}.png`;
    await QRCode.toFile(path.join(outDir, file), url, { margin: 2, width: 400, errorCorrectionLevel: 'M' });
    cards.push(`<figure><img src="${file}" width="240" height="240" alt="QR"><figcaption><b>${labels[c.collectorId]}</b><br>${c.name}<br><small>SAMPLE data</small></figcaption></figure>`);
  }

  const html = `<!doctype html><meta charset="utf-8"><title>GiveTrail demo QR cards</title>
<style>body{font:16px system-ui;margin:24px}figure{display:inline-block;margin:12px;text-align:center}img{border:1px solid #ccc}</style>
<h1>GiveTrail demo QR cards (SAMPLE data)</h1>${cards.join('\n')}`;
  fs.writeFileSync(path.join(outDir, 'index.html'), html);
  console.log(`Wrote ${cards.length} QR codes to ${outDir}`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
