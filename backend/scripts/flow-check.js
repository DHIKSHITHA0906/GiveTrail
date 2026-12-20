#!/usr/bin/env node
'use strict';
// Runs the team's test script (plan section 12) against the DEPLOYED API.
//   node --env-file=.env scripts/flow-check.js --smoke     public checks only (needs seeded data)
//   node --env-file=.env scripts/flow-check.js             full flow (needs the 4 tokens)
//
// ASSUMPTIONS about Person A's endpoints (check them against what A actually built):
//   POST /needs body {city, category, title, needed} -> response contains needId (top level or under "need")
//   POST /needs/{id}/pledge body {qty} -> response contains pledgeId and code (top level or under "pledge")
//   POST /pledges/{id}/confirm body {code}
//   Authorization header carries the raw ID token (no "Bearer ").
const crypto = require('crypto');
const { IDS } = require('../seed/data');

const API = (process.env.API_URL || '').replace(/\/$/, '');
let passed = 0;
let failed = 0;

function check(name, ok, detail = '') {
  if (ok) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? '  -> ' + detail : ''}`);
  }
}

async function call(method, path, { token, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { ...(token ? { Authorization: token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch (e) {
    /* empty body */
  }
  return { status: res.status, data };
}

const pick = (obj, ...keys) => {
  for (const k of keys) {
    const val = k.split('.').reduce((o, p) => (o == null ? undefined : o[p]), obj);
    if (val !== undefined) return val;
  }
  return undefined;
};
const ok = (r) => r.status >= 200 && r.status < 300;
const msg = (r) => JSON.stringify(r.data);

async function smoke() {
  console.log('\nPublic checks (seeded data)');
  const expect = [
    [IDS.collectors.ashaValid, 'VALID'],
    [IDS.collectors.ashaExpired, 'EXPIRED'],
    [IDS.collectors.ashaRevoked, 'REVOKED'],
    [IDS.collectors.pendingOrgCard, 'NOT_VERIFIED'],
    ['00000000-0000-4000-8000-000000000000', 'NOT_VERIFIED'],
  ];
  for (const [id, want] of expect) {
    const r = await call('GET', `/verify/${id}`);
    check(`verify ${id.slice(0, 8)}... is ${want}`, r.status === 200 && r.data && r.data.result === want, msg(r));
  }
  const orgs = await call('GET', '/orgs?city=Chennai');
  check('GET /orgs?city=Chennai lists verified orgs only', ok(orgs) && orgs.data.orgs.every((o) => o.tier >= 1), msg(orgs));
  const needs = await call('GET', '/needs?city=Chennai');
  check('GET /needs?city=Chennai works', ok(needs), msg(needs));
}

async function fullFlow() {
  const t = { org: process.env.TOKEN_ORG, admin: process.env.TOKEN_ADMIN, d1: process.env.TOKEN_DONOR1, d2: process.env.TOKEN_DONOR2 };
  for (const [k, val] of Object.entries(t)) if (!val) throw new Error(`Set TOKEN_${k === 'org' ? 'ORG' : k === 'admin' ? 'ADMIN' : k === 'd1' ? 'DONOR1' : 'DONOR2'} first (see scripts/get-token.js)`);

  console.log('\n1. Register an organisation, admin approves as Tier 1');
  let reg = await call('POST', '/orgs', { token: t.org, body: { name: 'TEST Flow Trust', type: 'shelter', city: 'Chennai', regNumber: 'TEST-REG-001' } });
  let orgId = pick(reg.data, 'org.orgId');
  if (reg.status === 409 && reg.data && reg.data.orgId) {
    orgId = reg.data.orgId;
    console.log('  (this org login already has an organisation, reusing it)');
  } else {
    check('organisation registered', reg.status === 201 && orgId, msg(reg));
  }
  const tier = await call('PATCH', `/admin/orgs/${orgId}/tier`, { token: t.admin, body: { tier: 1 } });
  check('admin set Tier 1', ok(tier) && pick(tier.data, 'org.tier') === 1, msg(tier));

  console.log('\n2. Organisation posts a need for 5 blankets and creates a collector card');
  const need = await call('POST', '/needs', { token: t.org, body: { city: 'Chennai', category: 'blankets', title: '5 blankets (TEST)', needed: 5 } });
  const needId = pick(need.data, 'needId', 'need.needId');
  check('need created', ok(need) && needId, msg(need));
  const card = await call('POST', '/collectors', { token: t.org, body: { name: 'Test Collector' } });
  const collectorId = pick(card.data, 'collector.collectorId');
  check('collector card created with QR', card.status === 201 && collectorId && String(card.data.qrDataUrl).startsWith('data:image/png'), msg(card));

  console.log('\n3. Scan QR shows Valid, then Revoked after revoking');
  let ver = await call('GET', `/verify/${collectorId}`);
  check('card shows VALID', pick(ver.data, 'result') === 'VALID', msg(ver));
  const rev = await call('POST', `/collectors/${collectorId}/revoke`, { token: t.org });
  check('card revoked', ok(rev), msg(rev));
  ver = await call('GET', `/verify/${collectorId}`);
  check('card now shows REVOKED', pick(ver.data, 'result') === 'REVOKED', msg(ver));

  console.log('\n4. Two donors pledge 3 blankets each at the same time (only 5 are needed)');
  const [p1, p2] = await Promise.all([
    call('POST', `/needs/${needId}/pledge`, { token: t.d1, body: { qty: 3 } }),
    call('POST', `/needs/${needId}/pledge`, { token: t.d2, body: { qty: 3 } }),
  ]);
  const winners = [p1, p2].filter(ok);
  check('exactly one pledge succeeds', winners.length === 1, `statuses ${p1.status} and ${p2.status}`);
  const loser = [p1, p2].find((r) => !ok(r));
  if (loser) console.log(`  (the other donor was told: ${msg(loser)})`);
  const winner = winners[0];
  const winnerToken = winner === p1 ? t.d1 : t.d2;
  const pledgeId = pick(winner && winner.data, 'pledgeId', 'pledge.pledgeId');
  const code = String(pick(winner && winner.data, 'code', 'pledge.code') || '');
  check('winning pledge has a 6-digit code', /^\d{6}$/.test(code), code);

  console.log('\n5. Wrong code rejected, right code accepted');
  const wrongCode = code === '000000' ? '111111' : '000000';
  const bad = await call('POST', `/pledges/${pledgeId}/confirm`, { token: t.org, body: { code: wrongCode } });
  check('wrong code rejected', !ok(bad), msg(bad));
  const good = await call('POST', `/pledges/${pledgeId}/confirm`, { token: t.org, body: { code } });
  check('right code accepted (Received)', ok(good), msg(good));

  console.log('\n6. Organisation uploads a proof photo, donor sees it');
  const { solidPng } = require('../seed/data');
  const png = solidPng(200, 120, [90 + Math.floor(Math.random() * 100), 140, 110]);
  const up = await call('POST', `/pledges/${pledgeId}/proof/upload-url`, { token: t.org, body: { contentType: 'image/png' } });
  check('got upload URL', ok(up) && up.data.uploadUrl, msg(up));
  const put = await fetch(up.data.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: png });
  check('photo uploaded to S3', put.ok, `S3 said ${put.status} (check bucket CORS if this is a browser)`);
  const rec = await call('POST', `/pledges/${pledgeId}/proof`, {
    token: t.org,
    body: { s3Key: up.data.s3Key, lat: 13.0827, lng: 80.2707, imageHash: crypto.createHash('sha256').update(png).digest('hex') },
  });
  check('proof recorded', rec.status === 201, msg(rec));
  const view = await call('GET', `/pledges/${pledgeId}/proof`, { token: winnerToken });
  check('donor can see the proof photo link', ok(view) && String(view.data.imageUrl).startsWith('https://'), msg(view));
}

(async () => {
  if (!API) throw new Error('Set API_URL first');
  await smoke();
  if (!process.argv.includes('--smoke')) await fullFlow();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
