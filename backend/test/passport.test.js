'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { db, event, stub, restore, parse } = require('./helpers');
const { handler } = require('../src/passport');
const { computeStats, computeBadges, certificateNumber } = require('../src/lib/badges');

const donor = { sub: 'u-donor', groups: ['donor'] };
const needs = {
  n1: { needId: 'n1', orgId: 'o1', title: '30 blankets', category: 'blankets' },
  n2: { needId: 'n2', orgId: 'o2', title: 'Dinner for 40', category: 'food' },
};
const orgs = {
  o1: { orgId: 'o1', name: 'Asha Trust', tier: 2, status: 'approved' },
  o2: { orgId: 'o2', name: 'Anbu Home', tier: 1, status: 'approved' },
};
const pledges = [
  { pledgeId: 'p1', needId: 'n1', donorId: 'u-donor', qty: 5, status: 'received', createdAt: '2026-12-01', receivedAt: '2026-12-02' },
  { pledgeId: 'p2', needId: 'n2', donorId: 'u-donor', qty: 10, status: 'proof_uploaded', createdAt: '2026-12-03', receivedAt: '2026-12-04' },
  { pledgeId: 'p3', needId: 'n1', donorId: 'u-donor', qty: 2, status: 'pledged', createdAt: '2026-12-05' },
];

function wire() {
  stub(db, 'query', async () => pledges);
  stub(db, 'get', async (t, k) => (t === 'needs' ? needs[k.needId] : t === 'orgs' ? orgs[k.orgId] : pledges.find((p) => p.pledgeId === k.pledgeId) || null));
}
test.afterEach(restore);

test('stats and badges: new donor has nothing earned, progress shown', () => {
  const stats = computeStats([]);
  assert.equal(stats.completedDonations, 0);
  const badges = computeBadges(stats);
  assert.ok(badges.every((b) => !b.earned));
  assert.deepEqual(badges.find((b) => b.id === 'warm-hands').progress, { current: 0, target: 5 });
});

test('passport: counts only confirmed handoffs, awards the right badges', async () => {
  wire();
  const res = await handler(event({ resource: '/passport', user: { ...donor } }));
  const body = parse(res);
  assert.equal(res.statusCode, 200);
  assert.equal(body.stats.completedDonations, 2);
  assert.equal(body.stats.totalItems, 15);
  assert.equal(body.stats.warmItems, 5);
  assert.equal(body.stats.organisationsHelped, 2);
  assert.equal(body.stats.waitingForHandoff, 1);
  const earned = body.badges.filter((b) => b.earned).map((b) => b.id).sort();
  assert.deepEqual(earned, ['first-gift', 'full-circle', 'many-doors', 'warm-hands']);
  assert.equal(body.firstCertificatePledgeId, 'p1');
  assert.equal(body.history.length, 3);
  assert.equal(body.history.find((h) => h.pledgeId === 'p3').certificateAvailable, false);
});

test('passport: only donors may open it', async () => {
  wire();
  const res = await handler(event({ resource: '/passport', user: { sub: 'u-org', groups: ['org'] } }));
  assert.equal(res.statusCode, 403);
});

test('certificate: owner gets it for a completed donation, with a stable number', async () => {
  wire();
  const call = () => handler(event({ resource: '/passport/certificates/{pledgeId}', params: { pledgeId: 'p1' }, user: donor }));
  const a = parse(await call());
  const b = parse(await call());
  assert.equal(a.orgName, 'Asha Trust');
  assert.equal(a.qty, 5);
  assert.equal(a.verifiedNow, true);
  assert.equal(a.certificateNo, b.certificateNo);
  assert.equal(a.certificateNo, certificateNumber('p1'));
  assert.match(a.certificateNo, /^GT-[0-9A-F]{8}$/);
});

test('certificate: refused before the handoff is confirmed', async () => {
  wire();
  const res = await handler(event({ resource: '/passport/certificates/{pledgeId}', params: { pledgeId: 'p3' }, user: donor }));
  assert.equal(res.statusCode, 409);
  assert.equal(parse(res).code, 'NOT_COMPLETED');
});

test('certificate: someone else\'s donation looks the same as a missing one', async () => {
  wire();
  const res = await handler(event({ resource: '/passport/certificates/{pledgeId}', params: { pledgeId: 'p1' }, user: { sub: 'u-other', groups: ['donor'] } }));
  assert.equal(res.statusCode, 404);
});
