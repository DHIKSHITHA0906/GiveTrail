'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { db, event, stub, restore, parse } = require('./helpers');
const { handler } = require('../src/collectors');

const orgUser = { sub: 'u-org', groups: ['org'] };
const verifiedOrg = { orgId: 'o1', ownerUserId: 'u-org', tier: 1, status: 'approved', isSample: true };

test.afterEach(restore);

test('create card: donors are refused', async () => {
  const res = await handler(event({ method: 'POST', resource: '/collectors', user: { sub: 'u-d', groups: ['donor'] }, body: { name: 'Ravi' } }));
  assert.equal(res.statusCode, 403);
  assert.equal(parse(res).code, 'FORBIDDEN');
});

test('create card: anonymous callers get 401', async () => {
  const res = await handler(event({ method: 'POST', resource: '/collectors', body: { name: 'Ravi' } }));
  assert.equal(res.statusCode, 401);
});

test('create card: Tier 0 organisations are refused', async () => {
  stub(db, 'query', async () => [{ ...verifiedOrg, tier: 0, status: 'pending' }]);
  const res = await handler(event({ method: 'POST', resource: '/collectors', user: orgUser, body: { name: 'Ravi' } }));
  assert.equal(res.statusCode, 403);
  assert.equal(parse(res).code, 'ORG_NOT_VERIFIED');
});

test('create card: verified org gets a card and a PNG QR code pointing at /verify/{id}', async () => {
  let saved;
  stub(db, 'query', async () => [verifiedOrg]);
  stub(db, 'put', async (t, item) => { saved = item; return item; });
  const res = await handler(event({ method: 'POST', resource: '/collectors', user: orgUser, body: { name: 'Ravi', validDays: 30 } }));
  const body = parse(res);
  assert.equal(res.statusCode, 201);
  assert.equal(saved.orgId, 'o1');
  assert.equal(saved.status, 'active');
  assert.match(saved.collectorId, /^[0-9a-f-]{36}$/);
  assert.equal(body.collector.verifyUrl, `https://app.example.test/verify/${saved.collectorId}`);
  assert.ok(body.qrDataUrl.startsWith('data:image/png;base64,'));
});

test('create card: rejects silly input', async () => {
  stub(db, 'query', async () => [verifiedOrg]);
  const res = await handler(event({ method: 'POST', resource: '/collectors', user: orgUser, body: { name: 'R', validDays: 9999 } }));
  assert.equal(res.statusCode, 400);
});

test('revoke: another organisation cannot revoke this card', async () => {
  stub(db, 'get', async () => ({ collectorId: 'c1', orgId: 'someone-else' }));
  stub(db, 'query', async () => [verifiedOrg]);
  const res = await handler(event({ method: 'POST', resource: '/collectors/{collectorId}/revoke', params: { collectorId: 'c1' }, user: orgUser }));
  assert.equal(res.statusCode, 403);
});

test('revoke: owner can revoke', async () => {
  let call;
  stub(db, 'get', async () => ({ collectorId: 'c1', orgId: 'o1', name: 'Ravi', status: 'active' }));
  stub(db, 'query', async () => [verifiedOrg]);
  stub(db, 'update', async (t, k, opts) => { call = opts; return { collectorId: 'c1', name: 'Ravi', status: 'revoked' }; });
  const res = await handler(event({ method: 'POST', resource: '/collectors/{collectorId}/revoke', params: { collectorId: 'c1' }, user: orgUser }));
  assert.equal(res.statusCode, 200);
  assert.equal(call.values[':r'], 'revoked');
  assert.equal(parse(res).collector.status, 'revoked');
});

test('revoke: admin can revoke any card', async () => {
  stub(db, 'get', async () => ({ collectorId: 'c1', orgId: 'anyone' }));
  stub(db, 'update', async () => ({ collectorId: 'c1', status: 'revoked' }));
  const res = await handler(event({ method: 'POST', resource: '/collectors/{collectorId}/revoke', params: { collectorId: 'c1' }, user: { sub: 'u-admin', groups: ['admin'] } }));
  assert.equal(res.statusCode, 200);
});
