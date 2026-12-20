'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { db, s3, event, stub, restore, parse } = require('./helpers');
const admin = require('../src/admin');
const orgs = require('../src/orgs');
const { parseGroups } = require('../src/lib/auth');
const { buildSeed, IDS } = require('../seed/data');

const adminUser = { sub: 'u-admin', groups: ['admin'] };
test.afterEach(restore);

test('parseGroups understands the shapes Cognito sends', () => {
  assert.deepEqual(parseGroups('org'), ['org']);
  assert.deepEqual(parseGroups('[org admin]'), ['org', 'admin']);
  assert.deepEqual(parseGroups('a,b'), ['a', 'b']);
  assert.deepEqual(parseGroups(undefined), []);
});

test('admin: only admins can change tiers', async () => {
  const res = await admin.handler(event({ method: 'PATCH', resource: '/admin/orgs/{orgId}/tier', params: { orgId: 'o1' }, user: { sub: 'u', groups: ['org'] }, body: { tier: 2 } }));
  assert.equal(res.statusCode, 403);
});

test('admin: tier 1 approves, tier 0 sends back to pending, reject flag rejects', async () => {
  let seen;
  stub(db, 'update', async (t, k, opts) => { seen = opts.values; return { orgId: 'o1' }; });
  const call = (body) => admin.handler(event({ method: 'PATCH', resource: '/admin/orgs/{orgId}/tier', params: { orgId: 'o1' }, user: adminUser, body }));
  await call({ tier: 1 });
  assert.equal(seen[':s'], 'approved');
  await call({ tier: 0 });
  assert.equal(seen[':s'], 'pending');
  await call({ tier: 0, reject: true });
  assert.equal(seen[':s'], 'rejected');
  const bad = await call({ tier: 7 });
  assert.equal(bad.statusCode, 400);
});

test('admin: unknown org gives 404', async () => {
  stub(db, 'update', async () => { const e = new Error('x'); e.name = 'ConditionalCheckFailedException'; throw e; });
  const res = await admin.handler(event({ method: 'PATCH', resource: '/admin/orgs/{orgId}/tier', params: { orgId: 'nope' }, user: adminUser, body: { tier: 1 } }));
  assert.equal(res.statusCode, 404);
});

test('admin: document links are presigned and short-lived', async () => {
  stub(db, 'get', async () => ({ orgId: 'o1', docKeys: [{ key: 'docs/o1/a.pdf', fileName: 'cert.pdf', contentType: 'application/pdf' }] }));
  stub(s3, 'presignGet', async (b, key) => `https://signed.example/${key}`);
  const res = await admin.handler(event({ resource: '/admin/orgs/{orgId}/docs', params: { orgId: 'o1' }, user: adminUser }));
  assert.equal(parse(res).docs[0].url, 'https://signed.example/docs/o1/a.pdf');
});

test('orgs: registering creates a Tier 0 pending org owned by the caller', async () => {
  let saved;
  stub(db, 'query', async () => []);
  stub(db, 'put', async (t, item) => { saved = item; return item; });
  const res = await orgs.handler(event({ method: 'POST', resource: '/orgs', user: { sub: 'u-org', groups: ['org'] }, body: { name: 'Hope Trust', type: 'shelter', city: 'Chennai', regNumber: 'REG-99' } }));
  assert.equal(res.statusCode, 201);
  assert.equal(saved.tier, 0);
  assert.equal(saved.status, 'pending');
  assert.equal(saved.ownerUserId, 'u-org');
});

test('orgs: a second registration from the same login is a conflict', async () => {
  stub(db, 'query', async () => [{ orgId: 'existing' }]);
  const res = await orgs.handler(event({ method: 'POST', resource: '/orgs', user: { sub: 'u-org', groups: ['org'] }, body: { name: 'Hope Trust', type: 'shelter', city: 'Chennai', regNumber: 'REG-99' } }));
  assert.equal(res.statusCode, 409);
  assert.equal(parse(res).orgId, 'existing');
});

test('orgs: public list never exposes registration numbers or owners', async () => {
  stub(db, 'scan', async () => [{ orgId: 'o1', name: 'A', type: 'shelter', city: 'Chennai', tier: 2, regNumber: 'SECRET', ownerUserId: 'SECRET2' }]);
  const res = await orgs.handler(event({ resource: '/orgs', query: { city: 'Chennai' } }));
  assert.ok(!res.body.includes('SECRET'));
});

test('seed data: counters agree with pledges, everything labelled SAMPLE, IDs stable', () => {
  const s = buildSeed(new Date('2026-12-19T00:00:00Z'));
  for (const n of s.needs) {
    const ps = s.pledges.filter((p) => p.needId === n.needId);
    const pledged = ps.reduce((a, p) => a + p.qty, 0);
    assert.equal(n.remaining, n.needed - pledged, n.needId);
    assert.ok(n.remaining >= 0);
  }
  const race = s.needs.find((n) => n.needId === IDS.needs.blanketsRace);
  assert.equal(race.remaining, 5);
  assert.ok([...s.orgs, ...s.collectors, ...s.needs, ...s.pledges, ...s.proofs].every((x) => x.isSample === true));
  assert.ok(s.orgs.every((o) => o.name.startsWith('SAMPLE')));
  assert.equal(s.collectors.find((c) => c.collectorId === IDS.collectors.ashaValid).collectorId, '11111111-1111-4111-8111-111111111111');
  assert.ok(s.pledges.every((p) => /^\d{6}$/.test(p.code)));
});

test('seed data: the four demo cards produce the four outcomes', () => {
  const { computeCardResult } = require('../src/verify');
  const now = new Date('2026-12-19T00:00:00Z');
  const s = buildSeed(now);
  const byId = (id) => s.collectors.find((c) => c.collectorId === id);
  const orgOf = (c) => s.orgs.find((o) => o.orgId === c.orgId);
  const outcome = (id) => computeCardResult(byId(id), orgOf(byId(id)), now);
  assert.equal(outcome(IDS.collectors.ashaValid), 'VALID');
  assert.equal(outcome(IDS.collectors.ashaExpired), 'EXPIRED');
  assert.equal(outcome(IDS.collectors.ashaRevoked), 'REVOKED');
  assert.equal(outcome(IDS.collectors.pendingOrgCard), 'NOT_VERIFIED');
});
