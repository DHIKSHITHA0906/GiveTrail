'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { db, event, stub, restore, parse } = require('./helpers');
const { handler, computeCardResult } = require('../src/verify');

const now = new Date('2026-12-19T10:00:00Z');
const org = { orgId: 'o1', name: 'SAMPLE Trust', tier: 2, status: 'approved', isSample: true, ownerUserId: 'secret-owner' };
const card = { collectorId: 'c1', orgId: 'o1', name: 'Ravi', validUntil: '2027-01-01T00:00:00Z', status: 'active' };

test.afterEach(restore);

test('computeCardResult covers every outcome', () => {
  assert.equal(computeCardResult(card, org, now), 'VALID');
  assert.equal(computeCardResult({ ...card, validUntil: '2026-12-01T00:00:00Z' }, org, now), 'EXPIRED');
  assert.equal(computeCardResult({ ...card, status: 'revoked' }, org, now), 'REVOKED');
  assert.equal(computeCardResult(card, { ...org, tier: 0, status: 'pending' }, now), 'NOT_VERIFIED');
  assert.equal(computeCardResult(card, { ...org, status: 'rejected' }, now), 'NOT_VERIFIED');
  assert.equal(computeCardResult(null, org, now), 'NOT_VERIFIED');
  assert.equal(computeCardResult(card, null, now), 'NOT_VERIFIED');
  assert.equal(computeCardResult({ ...card, validUntil: 'garbage' }, org, now), 'EXPIRED');
});

test('verify: valid card returns org name, tier and collector name but no internals', async () => {
  stub(db, 'get', async (t, k) => (t === 'collectors' ? { ...card, validUntil: '2999-01-01T00:00:00Z' } : org));
  const res = await handler(event({ resource: '/verify/{collectorId}', params: { collectorId: 'c1-aaaaaaaa' } }));
  const body = parse(res);
  assert.equal(res.statusCode, 200);
  assert.equal(body.result, 'VALID');
  assert.equal(body.orgName, 'SAMPLE Trust');
  assert.equal(body.collectorName, 'Ravi');
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.ok(!JSON.stringify(body).includes('secret-owner'), 'owner id must never leak');
});

test('verify: unknown id returns NOT_VERIFIED with no org details', async () => {
  stub(db, 'get', async () => null);
  const res = await handler(event({ resource: '/verify/{collectorId}', params: { collectorId: 'nonexistent-id' } }));
  const body = parse(res);
  assert.equal(res.statusCode, 200);
  assert.equal(body.result, 'NOT_VERIFIED');
  assert.equal(body.orgName, undefined);
});

test('verify: malformed id never touches the database', async () => {
  stub(db, 'get', async () => { throw new Error('db should not be called'); });
  const res = await handler(event({ resource: '/verify/{collectorId}', params: { collectorId: "x'; drop--" } }));
  assert.equal(parse(res).result, 'NOT_VERIFIED');
});

test('verify: revoked card shows REVOKED without the collector name', async () => {
  stub(db, 'get', async (t) => (t === 'collectors' ? { ...card, status: 'revoked' } : org));
  const body = parse(await handler(event({ resource: '/verify/{collectorId}', params: { collectorId: 'c1-aaaaaaaa' } })));
  assert.equal(body.result, 'REVOKED');
  assert.equal(body.collectorName, undefined);
  assert.ok(!/fraud|fake|scam/i.test(body.message), 'never accuse anyone');
});
