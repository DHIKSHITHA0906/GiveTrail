'use strict';
// Pure data builder (no AWS calls) so it can be unit-tested.
// Every record is labelled SAMPLE. IDs are FIXED so demo QR codes keep working after every reseed.
const zlib = require('zlib');
const crypto = require('crypto');

const IDS = {
  orgs: {
    asha: 'org-sample-asha',
    anbu: 'org-sample-anbu',
    karunai: 'org-sample-karunai',
    pending: 'org-sample-pending',
  },
  collectors: {
    ashaValid: '11111111-1111-4111-8111-111111111111',
    ashaExpired: '22222222-2222-4222-8222-222222222222',
    ashaRevoked: '33333333-3333-4333-8333-333333333333',
    pendingOrgCard: '44444444-4444-4444-8444-444444444444', // card of an unverified org -> NOT_VERIFIED
    anbuValid: '55555555-5555-4555-8555-555555555555',
  },
  needs: {
    blanketsRace: 'need-sample-blankets-race', // 5 blankets, untouched: use for the double-pledge demo
    blanketsBig: 'need-sample-blankets-big',
    notebooks: 'need-sample-notebooks',
    dinner: 'need-sample-dinner',
    sweaters: 'need-sample-sweaters',
    blanketsCbe: 'need-sample-blankets-cbe',
    books: 'need-sample-books',
  },
  pledges: {
    pledgedOnly: 'pledge-sample-1',
    received: 'pledge-sample-2',
    withProof: 'pledge-sample-3',
  },
  proofs: { one: 'proof-sample-1' },
};

// ---- tiny solid-colour PNG generator (placeholder proof photo, no image library needed) ----
function crc32(buf) {
  let crc = 0xffffffff;
  for (const b of buf) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function solidPng(w, h, [r, g, b]) {
  const row = Buffer.alloc(1 + w * 3);
  for (let x = 0; x < w; x++) {
    row[1 + x * 3] = r;
    row[2 + x * 3] = g;
    row[3 + x * 3] = b;
  }
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const daysFrom = (now, d) => new Date(now.getTime() + d * 86400000).toISOString();

function buildSeed(now = new Date(), { owners = {} } = {}) {
  const owner = (orgId) => owners[orgId] || `sample-owner-${orgId.replace('org-sample-', '')}`;
  const created = daysFrom(now, -30);

  const orgs = [
    { orgId: IDS.orgs.asha, name: 'SAMPLE Asha Illam Trust', type: 'orphanage', city: 'Chennai', regNumber: 'SAMPLE-REG-001', darpanId: 'SAMPLE-DP-001', tier: 2, status: 'approved' },
    { orgId: IDS.orgs.anbu, name: 'SAMPLE Anbu Elders Home', type: 'elder_care', city: 'Chennai', regNumber: 'SAMPLE-REG-002', tier: 1, status: 'approved' },
    { orgId: IDS.orgs.karunai, name: 'SAMPLE Karunai Night Shelter', type: 'shelter', city: 'Coimbatore', regNumber: 'SAMPLE-REG-003', tier: 1, status: 'approved' },
    { orgId: IDS.orgs.pending, name: 'SAMPLE Pending Seva Society', type: 'other', city: 'Chennai', regNumber: 'SAMPLE-REG-004', tier: 0, status: 'pending' },
  ].map((o) => ({ ...o, ownerUserId: owner(o.orgId), docKeys: [], createdAt: created, isSample: true }));

  const collectors = [
    { collectorId: IDS.collectors.ashaValid, orgId: IDS.orgs.asha, name: 'Ravi (SAMPLE collector)', validUntil: daysFrom(now, 90), status: 'active' },
    { collectorId: IDS.collectors.ashaExpired, orgId: IDS.orgs.asha, name: 'Meena (SAMPLE collector)', validUntil: daysFrom(now, -10), status: 'active' },
    { collectorId: IDS.collectors.ashaRevoked, orgId: IDS.orgs.asha, name: 'Karthik (SAMPLE collector)', validUntil: daysFrom(now, 60), status: 'revoked', revokedAt: daysFrom(now, -2) },
    { collectorId: IDS.collectors.pendingOrgCard, orgId: IDS.orgs.pending, name: 'Unknown (SAMPLE collector)', validUntil: daysFrom(now, 60), status: 'active' },
    { collectorId: IDS.collectors.anbuValid, orgId: IDS.orgs.anbu, name: 'Lakshmi (SAMPLE collector)', validUntil: daysFrom(now, 90), status: 'active' },
  ].map((c) => ({ ...c, createdAt: created, isSample: true }));

  const needDefs = [
    { needId: IDS.needs.blanketsRace, orgId: IDS.orgs.asha, city: 'Chennai', category: 'blankets', title: '5 blankets (SAMPLE)', needed: 5, priority: 9 },
    { needId: IDS.needs.blanketsBig, orgId: IDS.orgs.asha, city: 'Chennai', category: 'blankets', title: '30 blankets (SAMPLE)', needed: 30, priority: 8 },
    { needId: IDS.needs.notebooks, orgId: IDS.orgs.asha, city: 'Chennai', category: 'stationery', title: '10 notebooks (SAMPLE)', needed: 10, priority: 4 },
    { needId: IDS.needs.dinner, orgId: IDS.orgs.anbu, city: 'Chennai', category: 'food', title: 'Dinner for 40 (SAMPLE)', needed: 40, priority: 5 },
    { needId: IDS.needs.sweaters, orgId: IDS.orgs.anbu, city: 'Chennai', category: 'clothes', title: '20 sweaters or jackets (SAMPLE)', needed: 20, priority: 6 },
    { needId: IDS.needs.blanketsCbe, orgId: IDS.orgs.karunai, city: 'Coimbatore', category: 'blankets', title: '15 blankets (SAMPLE)', needed: 15, priority: 8 },
    { needId: IDS.needs.books, orgId: IDS.orgs.karunai, city: 'Coimbatore', category: 'books', title: '25 story books (SAMPLE)', needed: 25, priority: 2 },
  ];

  const pledgeDefs = [
    { pledgeId: IDS.pledges.pledgedOnly, needId: IDS.needs.blanketsBig, donorId: 'sample-donor-1', qty: 5, code: '482913', status: 'pledged' },
    { pledgeId: IDS.pledges.received, needId: IDS.needs.blanketsBig, donorId: 'sample-donor-2', qty: 10, code: '730256', status: 'received', receivedAt: daysFrom(now, -1) },
    { pledgeId: IDS.pledges.withProof, needId: IDS.needs.dinner, donorId: 'sample-donor-1', qty: 10, code: '195847', status: 'proof_uploaded', receivedAt: daysFrom(now, -2), proofId: IDS.proofs.one, proofAt: daysFrom(now, -2) },
  ];
  const pledges = pledgeDefs.map((p) => ({ ...p, createdAt: daysFrom(now, -3), isSample: true }));

  // Counters are computed from the pledges so they can never disagree.
  const needs = needDefs.map((n) => {
    const mine = pledges.filter((p) => p.needId === n.needId);
    const pledgedQty = mine.reduce((s, p) => s + p.qty, 0);
    const receivedQty = mine.filter((p) => p.status === 'received' || p.status === 'proof_uploaded').reduce((s, p) => s + p.qty, 0);
    return { ...n, remaining: n.needed - pledgedQty, received: receivedQty, status: 'open', createdAt: created, isSample: true };
  });

  const placeholderPng = solidPng(480, 320, [196, 170, 120]);
  const proofKey = `proofs/${IDS.pledges.withProof}/sample-placeholder.png`;
  const proofs = [
    {
      proofId: IDS.proofs.one,
      pledgeId: IDS.pledges.withProof,
      orgId: IDS.orgs.anbu,
      s3Key: proofKey,
      imageHash: crypto.createHash('sha256').update(placeholderPng).digest('hex'),
      lat: 13.0827,
      lng: 80.2707,
      locationRecorded: true,
      takenAt: daysFrom(now, -2),
      isSample: true,
    },
  ];

  return { orgs, collectors, needs, pledges, proofs, placeholder: { key: proofKey, buffer: placeholderPng } };
}

module.exports = { IDS, buildSeed, solidPng };
