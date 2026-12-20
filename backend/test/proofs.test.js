'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { db, s3, event, stub, restore, parse } = require('./helpers');
const { handler } = require('../src/proofs');

const orgUser = { sub: 'u-org', groups: ['org'] };
const pledge = { pledgeId: 'p1', needId: 'n1', donorId: 'u-donor', status: 'received', isSample: true };
const need = { needId: 'n1', orgId: 'o1' };
const org = { orgId: 'o1', ownerUserId: 'u-org', tier: 1, status: 'approved' };
const HASH = 'a'.repeat(64);
const route = { method: 'POST', resource: '/pledges/{pledgeId}/proof', params: { pledgeId: 'p1' }, user: orgUser };

function wire({ pledgeOverride = {}, dupes = [], head = { ContentLength: 5000, ContentType: 'image/png' } } = {}) {
  const tx = [];
  stub(db, 'get', async (t) => (t === 'pledges' ? { ...pledge, ...pledgeOverride } : need));
  stub(db, 'query', async (t, opts) => (opts.index === 'imageHash-index' ? dupes : [org]));
  stub(s3, 'head', async () => head);
  stub(db, 'transact', async (items) => { tx.push(...items); });
  return tx;
}

test.afterEach(restore);

test('record proof: success writes proof and flips pledge to proof_uploaded in one transaction', async () => {
  const tx = wire();
  const res = await handler(event({ ...route, body: { s3Key: 'proofs/p1/abc.png', imageHash: HASH, lat: 13.08, lng: 80.27 } }));
  const body = parse(res);
  assert.equal(res.statusCode, 201);
  assert.equal(tx.length, 2);
  assert.equal(tx[0].Put.Item.imageHash, HASH);
  assert.equal(tx[1].Update.ExpressionAttributeValues[':pu'], 'proof_uploaded');
  assert.ok(body.proof.takenAt, 'server time recorded');
  assert.equal(body.proof.locationRecorded, true);
});

test('record proof: takenAt comes from the server even if the client sends one', async () => {
  const tx = wire();
  await handler(event({ ...route, body: { s3Key: 'proofs/p1/abc.png', imageHash: HASH, clientTakenAt: '1999-01-01T00:00:00Z' } }));
  assert.notEqual(tx[0].Put.Item.takenAt, '1999-01-01T00:00:00Z');
  assert.equal(tx[0].Put.Item.clientTakenAt, '1999-01-01T00:00:00Z');
  assert.equal(tx[0].Put.Item.locationRecorded, false);
});

test('record proof: refused until the handoff code has been confirmed', async () => {
  wire({ pledgeOverride: { status: 'pledged' } });
  const res = await handler(event({ ...route, body: { s3Key: 'proofs/p1/abc.png', imageHash: HASH } }));
  assert.equal(res.statusCode, 409);
  assert.equal(parse(res).code, 'NOT_RECEIVED');
});

test('record proof: a second proof for the same pledge is refused', async () => {
  wire({ pledgeOverride: { status: 'proof_uploaded' } });
  const res = await handler(event({ ...route, body: { s3Key: 'proofs/p1/abc.png', imageHash: HASH } }));
  assert.equal(parse(res).code, 'PROOF_EXISTS');
});

test('record proof: the same photo used for a different pledge is rejected', async () => {
  wire({ dupes: [{ proofId: 'x', pledgeId: 'other-pledge', imageHash: HASH }] });
  const res = await handler(event({ ...route, body: { s3Key: 'proofs/p1/abc.png', imageHash: HASH } }));
  assert.equal(res.statusCode, 409);
  assert.equal(parse(res).code, 'DUPLICATE_PHOTO');
});

test('record proof: a key from another pledge is rejected', async () => {
  wire();
  const res = await handler(event({ ...route, body: { s3Key: 'proofs/other/abc.png', imageHash: HASH } }));
  assert.equal(parse(res).code, 'BAD_KEY');
});

test('record proof: file must actually exist, be an image and be small', async () => {
  wire({ head: null });
  let res = await handler(event({ ...route, body: { s3Key: 'proofs/p1/abc.png', imageHash: HASH } }));
  assert.equal(parse(res).code, 'UPLOAD_MISSING');
  restore();
  wire({ head: { ContentLength: 10, ContentType: 'application/pdf' } });
  res = await handler(event({ ...route, body: { s3Key: 'proofs/p1/abc.png', imageHash: HASH } }));
  assert.equal(parse(res).code, 'NOT_IMAGE');
  restore();
  wire({ head: { ContentLength: 50 * 1024 * 1024, ContentType: 'image/png' } });
  res = await handler(event({ ...route, body: { s3Key: 'proofs/p1/abc.png', imageHash: HASH } }));
  assert.equal(parse(res).code, 'TOO_LARGE');
});

test('record proof: a different organisation cannot add proof', async () => {
  wire();
  stub(db, 'query', async (t, opts) => (opts.index === 'imageHash-index' ? [] : [{ ...org, orgId: 'o-other' }]));
  const res = await handler(event({ ...route, body: { s3Key: 'proofs/p1/abc.png', imageHash: HASH } }));
  assert.equal(res.statusCode, 403);
});

test('record proof: latitude without longitude is rejected', async () => {
  wire();
  const res = await handler(event({ ...route, body: { s3Key: 'proofs/p1/abc.png', imageHash: HASH, lat: 13.08 } }));
  assert.equal(res.statusCode, 400);
});

test('view proof: donor sees own proof, a stranger does not', async () => {
  stub(db, 'get', async (t) => (t === 'pledges' ? { ...pledge, proofId: 'pr1', status: 'proof_uploaded' } : t === 'needs' ? need : { proofId: 'pr1', s3Key: 'proofs/p1/abc.png', takenAt: 'T', locationRecorded: true }));
  stub(s3, 'presignGet', async () => 'https://signed.example/photo');
  const view = { resource: '/pledges/{pledgeId}/proof', params: { pledgeId: 'p1' } };
  let res = await handler(event({ ...view, user: { sub: 'u-donor', groups: ['donor'] } }));
  assert.equal(res.statusCode, 200);
  assert.equal(parse(res).imageUrl, 'https://signed.example/photo');
  res = await handler(event({ ...view, user: { sub: 'u-stranger', groups: ['donor'] } }));
  assert.equal(res.statusCode, 403);
});
