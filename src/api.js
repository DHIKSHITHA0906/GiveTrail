// One file for ALL backend calls. Screens only import `api`.
// VITE_API_URL empty -> in-memory MOCK data (labelled SAMPLE). Set -> real API (shapes follow Person C's backend).
import { submitProof, getProof } from './proofCapture';

const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const MOCK = !BASE;
// Plan section 15: the Impact Passport page is cut third if the team falls behind. Set VITE_ENABLE_PASSPORT=false to hide it.
// Person A says "Bearer <token>", Person C's code sends the raw token. If calls return 401, flip VITE_AUTH_BEARER.
const BEARER = import.meta.env.VITE_AUTH_BEARER === 'true';
export const authValue = (t) => (BEARER ? 'Bearer ' + t : t);
export const PASSPORT = import.meta.env.VITE_ENABLE_PASSPORT !== 'false';

const decode = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return null; } };
export const session = {
  token() {
    if (MOCK) return null;
    const t = localStorage.getItem('idToken');
    const c = t && decode(t);
    if (!c || c.exp * 1000 < Date.now()) { localStorage.removeItem('idToken'); return null; }
    return t;
  },
  role() {
    if (MOCK) return localStorage.getItem('role') || 'donor';
    const c = decode(session.token() || '');
    const g = (c && c['cognito:groups']) || [];
    return ['admin', 'org', 'donor'].find((r) => g.includes(r)) || null;
  },
  loggedIn: () => !MOCK && !!session.token(),
  setRole: (r) => localStorage.setItem('role', r),
  logout: () => localStorage.removeItem('idToken'),
};

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const fail = (code, message) => Object.assign(new Error(message), { code });
const uid = () => Math.random().toString(36).slice(2, 8);
const un = (j, k) => (j && j[k] !== undefined ? j[k] : j);            // accepts {pledge:{...}} or {...}
const arr = (j, k) => (Array.isArray(j) ? j : (j && j[k]) || []);       // accepts [...] or {needs:[...]}

async function req(method, path, body) {
  const t = session.token();
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(t ? { Authorization: authValue(t) } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await res.json().catch(() => ({}));
  if (res.status === 401 && t) { session.logout(); window.dispatchEvent(new Event('gt-logout')); throw fail('UNAUTHORIZED', 'Your session has expired. Please log in again.'); }
  if (res.status === 401) throw fail('UNAUTHORIZED', 'Please log in to do this.');
  if (res.status === 403 && !j.error) throw fail('FORBIDDEN', 'You do not have access to this action.');
  if (!res.ok) throw fail(j.code || 'ERROR', j.error || j.message || 'Request failed');
  return j;
}
const enc = encodeURIComponent;

/* ---------- mock database ---------- */
const MY_ORG = 'o2';
const ID = { valid: '11111111-1111-4111-8111-111111111111', expired: '22222222-2222-4222-8222-222222222222', revoked: '33333333-3333-4333-8333-333333333333', unverified: '44444444-4444-4444-8444-444444444444' };
const MSG = {
  VALID: 'This card is valid. Check that the name on the card matches the person in front of you.',
  EXPIRED: 'This card has expired. Please ask the organisation for a current card.',
  REVOKED: 'This card is no longer valid. Please do not hand over items. Contact the organisation directly.',
  NOT_VERIFIED: 'We could not verify this card. Please do not hand over items. Ask the organisation to confirm directly, or donate to a verified organisation on the needs board.',
};
const TIER = ['Unverified', 'Tier 1 · Documents checked', 'Tier 2 · Field verified'];
const db = {
  orgs: [
    { orgId: 'o1', name: 'SAMPLE Asha Illam', city: 'Chennai', type: 'orphanage', tier: 2, status: 'approved' },
    { orgId: 'o2', name: 'SAMPLE Anbu Shelter', city: 'Chennai', type: 'shelter', tier: 1, status: 'approved' },
    { orgId: 'o3', name: 'SAMPLE New Hope Home', city: 'Chennai', type: 'other', tier: 0, status: 'pending' },
  ],
  needs: [
    { needId: 'n1', orgId: 'o2', city: 'Chennai', category: 'blankets', title: '30 blankets for the night shelter', needed: 30, remaining: 30, received: 0, priority: 9 },
    { needId: 'n2', orgId: 'o1', city: 'Chennai', category: 'stationery', title: '10 notebooks for study hour', needed: 10, remaining: 10, received: 0, priority: 2 },
    { needId: 'n3', orgId: 'o2', city: 'Chennai', category: 'food', title: 'Dinner for 40 on Sunday', needed: 40, remaining: 40, received: 0, priority: 4 },
    { needId: 'n4', orgId: 'o1', city: 'Chennai', category: 'blankets', title: '5 blankets (race demo)', needed: 5, remaining: 5, received: 0, priority: 8 },
  ],
  pledges: [],
  collectors: [
    { collectorId: ID.valid, orgId: 'o1', name: 'SAMPLE Ravi K', validUntil: '2027-12-31T00:00:00Z', status: 'active' },
    { collectorId: ID.expired, orgId: 'o1', name: 'SAMPLE Expired Card', validUntil: '2026-01-01T00:00:00Z', status: 'active' },
    { collectorId: ID.revoked, orgId: 'o1', name: 'SAMPLE Revoked Card', validUntil: '2027-12-31T00:00:00Z', status: 'revoked' },
    { collectorId: ID.unverified, orgId: 'o3', name: 'SAMPLE Unverified Card', validUntil: '2027-12-31T00:00:00Z', status: 'active' },
  ],
};
const orgOf = (id) => db.orgs.find((o) => o.orgId === id);
const needOf = (id) => db.needs.find((n) => n.needId === id);
const makePledge = (needId, qty, donorId) => {
  const n = needOf(needId);
  if (!n) throw fail('NOT_FOUND', 'Need not found');
  if (!(qty > 0)) throw fail('BAD_QTY', 'Enter a quantity of 1 or more');
  if (n.remaining < qty) throw fail('NOT_ENOUGH_LEFT', `Only ${n.remaining} left. Choose a smaller quantity.`);
  n.remaining -= qty; // mirrors DynamoDB: SET remaining = remaining - :q  IF remaining >= :q
  const p = { pledgeId: 'p' + uid(), needId, needTitle: n.title, donorId, qty, code: String(Math.floor(100000 + Math.random() * 900000)), status: 'pledged', createdAt: new Date().toISOString() };
  db.pledges.push(p);
  return p;
};
const toDataUrl = (f) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
const geo = () => new Promise((res) => navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude, locationRecorded: true }), () => res({ locationRecorded: false }), { timeout: 4000 }) : res({ locationRecorded: false }));

const DONE = ['received', 'proof_uploaded'];
function mockPassport() {
  const rows = db.pledges.filter((p) => p.donorId === 'me').map((p) => ({ p, n: needOf(p.needId) }));
  const done = rows.filter((r) => DONE.includes(r.p.status));
  const sum = (a) => a.reduce((s, r) => s + r.p.qty, 0);
  const stats = {
    completedDonations: done.length, totalItems: sum(done),
    warmItems: sum(done.filter((r) => ['blankets', 'clothes'].includes(r.n.category))),
    organisationsHelped: new Set(done.map((r) => r.n.orgId)).size,
    proofsReceived: rows.filter((r) => r.p.status === 'proof_uploaded').length,
  };
  const defs = [
    ['first-gift', 'First Gift', 'Your first donation was handed over and confirmed.', 1, stats.completedDonations],
    ['warm-hands', 'Warm Hands', 'Gave 5 or more blankets or clothes.', 5, stats.warmItems],
    ['full-circle', 'Full Circle', 'Received proof photo of a donation in use.', 1, stats.proofsReceived],
    ['many-doors', 'Many Doors', 'Helped 2 different organisations.', 2, stats.organisationsHelped],
    ['steady-giver', 'Steady Giver', 'Completed 5 donations.', 5, stats.completedDonations],
  ];
  const history = rows.map(({ p, n }) => ({ pledgeId: p.pledgeId, title: n.title, category: n.category, qty: p.qty, orgName: orgOf(n.orgId).name, status: p.status, createdAt: p.createdAt, receivedAt: p.receivedAt || null, hasProof: p.status === 'proof_uploaded', certificateAvailable: DONE.includes(p.status), isSample: true })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const first = history.filter((h) => h.certificateAvailable).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))[0];
  return {
    donorName: 'Demo Donor', stats, history, firstCertificatePledgeId: first ? first.pledgeId : null,
    badges: defs.map(([id, name, description, target, cur]) => ({ id, name, description, earned: cur >= target, progress: { current: Math.min(cur, target), target } })),
  };
}

const live = (mockFn, liveFn) => (MOCK ? async (...a) => { await wait(); return mockFn(...a); } : liveFn);

/* ---------- the API ---------- */
export const api = {
  listNeeds: live(
    (city) => db.needs.filter((n) => n.city === city && orgOf(n.orgId).tier >= 1).map((n) => ({ ...n, orgName: orgOf(n.orgId).name, tier: orgOf(n.orgId).tier })).sort((a, b) => b.priority - a.priority),
    async (city) => { // joins needs with the public org list, so Person A does not need to add orgName/tier
      const [n, o] = await Promise.all([req('GET', `/needs?city=${enc(city)}`), req('GET', `/orgs?city=${enc(city)}`)]);
      const orgs = Object.fromEntries(arr(o, 'orgs').map((x) => [x.orgId, x]));
      return arr(n, 'needs').filter((x) => orgs[x.orgId] && x.status !== 'closed').map((x) => ({ ...x, orgName: orgs[x.orgId].name, tier: orgs[x.orgId].tier })).sort((a, b) => (b.priority || 0) - (a.priority || 0));
    }
  ),
  pledge: live((id, qty) => makePledge(id, qty, 'me'), async (id, qty) => un(await req('POST', `/needs/${id}/pledge`, { qty }), 'pledge')),
  rival: live((id, qty) => makePledge(id, qty, 'rival'), async () => {}),
  myPledges: live(() => db.pledges.filter((p) => p.donorId === 'me').reverse(), async () => arr(await req('GET', '/pledges/mine'), 'pledges')),
  orgPledges: live( // NOT built yet: ask Person A for GET /pledges/org
    () => db.pledges.filter((p) => needOf(p.needId).orgId === MY_ORG).reverse(),
    async () => arr(await req('GET', '/pledges/org'), 'pledges')
  ),
  confirm: live((id, code) => {
    const p = db.pledges.find((x) => x.pledgeId === id);
    if (!p) throw fail('NOT_FOUND', 'No pledge with that reference');
    if (p.code !== String(code).trim()) throw fail('BAD_CODE', 'Wrong code. Ask the donor to check it.');
    p.status = 'received'; p.receivedAt = new Date().toISOString(); needOf(p.needId).received += p.qty;
  }, (id, code) => req('POST', `/pledges/${id}/confirm`, { code: String(code).trim() })),
  uploadProof: live(async (id, file) => {
    const p = db.pledges.find((x) => x.pledgeId === id);
    if (p.status !== 'received') throw fail('NOT_RECEIVED', 'Confirm the handoff code first, then upload the proof photo');
    p.proof = { imageUrl: await toDataUrl(file), takenAt: new Date().toISOString(), ...(await geo()) };
    p.status = 'proof_uploaded';
  }, (id, file) => submitProof({ apiUrl: BASE, token: authValue(session.token()), pledgeId: id, file })),
  getProof: live((id) => { const p = db.pledges.find((x) => x.pledgeId === id); if (!p || !p.proof) throw fail('NO_PROOF', 'No proof photo has been uploaded yet'); return p.proof; },
    (id) => getProof({ apiUrl: BASE, token: authValue(session.token()), pledgeId: id })),
  createNeed: live((d) => {
    if (orgOf(MY_ORG).tier < 1) throw fail('ORG_NOT_VERIFIED', 'Only verified organisations can post needs.');
    if (!d.title.trim() || !(d.needed > 0)) throw fail('BAD_INPUT', 'Add a title and a quantity.');
    const n = { needId: 'n' + uid(), orgId: MY_ORG, ...d, remaining: d.needed, received: 0, priority: 0 };
    db.needs.push(n); return n;
  }, async (d) => un(await req('POST', '/needs', d), 'need')),
  myOrg: live(() => ({ org: orgOf(MY_ORG) }), async () => {
    try { return { org: un(await req('GET', '/orgs/mine'), 'org') }; } catch (e) { if (e.code === 'NO_ORG') return { org: null }; throw e; }
  }),
  registerOrg: live((d) => d, async (d) => un(await req('POST', '/orgs', d), 'org')),
  uploadOrgDoc: live(() => {}, async (orgId, file) => {
    const { uploadUrl } = await req('POST', `/orgs/${orgId}/docs/upload-url`, { contentType: file.type, fileName: file.name });
    const r = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
    if (!r.ok) throw fail('UPLOAD_FAILED', 'Document upload failed. Use a PDF, JPG or PNG and try again.');
  }),
  listCollectors: live(() => db.collectors.filter((c) => c.orgId === MY_ORG).map((c) => ({ ...c, verifyUrl: `${location.origin}/verify/${c.collectorId}` })),
    async () => arr(await req('GET', '/collectors'), 'collectors')),
  createCollector: live(({ name, validDays }) => {
    const c = { collectorId: crypto.randomUUID(), orgId: MY_ORG, name, validUntil: new Date(Date.now() + validDays * 864e5).toISOString(), status: 'active' };
    db.collectors.push(c); return { ...c, verifyUrl: `${location.origin}/verify/${c.collectorId}` };
  }, async (d) => (await req('POST', '/collectors', d)).collector),
  revoke: live((id) => { const c = db.collectors.find((x) => x.collectorId === id.trim()); if (!c) throw fail('COLLECTOR_NOT_FOUND', 'Collector card not found'); c.status = 'revoked'; },
    (id) => req('POST', `/collectors/${id.trim()}/revoke`)),
  verify: live((id) => {
    const c = db.collectors.find((x) => x.collectorId === id), o = c && orgOf(c.orgId);
    if (!c || o.status !== 'approved' || o.tier < 1) return { result: 'NOT_VERIFIED', message: MSG.NOT_VERIFIED };
    const result = c.status === 'revoked' ? 'REVOKED' : new Date(c.validUntil) < new Date() ? 'EXPIRED' : 'VALID';
    return { result, message: MSG[result], orgName: o.name, tier: o.tier, tierLabel: TIER[o.tier], isSample: true, ...(result === 'VALID' ? { collectorName: c.name, validUntil: c.validUntil } : {}) };
  }, (id) => req('GET', `/verify/${enc(id)}`)),
  adminOrgs: live(() => db.orgs.filter((o) => o.status === 'pending'), async () => arr(await req('GET', '/admin/orgs?status=pending'), 'orgs')),
  setTier: live((id, tier, reject) => { const o = orgOf(id); o.tier = tier; o.status = tier >= 1 ? 'approved' : reject ? 'rejected' : 'pending'; },
    (id, tier, reject) => req('PATCH', `/admin/orgs/${id}/tier`, { tier, ...(reject ? { reject: true } : {}) })),
  orgDocs: live(() => [], async (id) => arr(await req('GET', `/admin/orgs/${id}/docs`), 'docs')),
  runColdCheck: live(() => ({ message: 'Cold-night check finished (sample data).' }), () => req('POST', '/admin/run-cold-check')),
  passport: live(() => mockPassport(), () => req('GET', '/passport')),
  certificate: live((id) => {
    const p = db.pledges.find((x) => x.pledgeId === id && x.donorId === 'me');
    if (!p) throw fail('PLEDGE_NOT_FOUND', 'Donation not found');
    if (!DONE.includes(p.status)) throw fail('NOT_COMPLETED', 'A certificate is available after the organisation confirms your handoff code');
    const n = needOf(p.needId), o = orgOf(n.orgId);
    return { certificateNo: 'GT-' + p.pledgeId.slice(1).toUpperCase().padEnd(8, '0'), donorName: 'Demo Donor', itemTitle: n.title, qty: p.qty, orgName: o.name, tierLabel: TIER[o.tier], verifiedNow: true, receivedAt: p.receivedAt, isSample: true, statement: 'This donation was handed over and the handoff code was confirmed by the receiving organisation.' };
  }, (id) => req('GET', `/passport/certificates/${id}`)),
};
