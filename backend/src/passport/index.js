'use strict';
// GET /passport                            donor   Impact Passport: stats, badges, history
// GET /passport/certificates/{pledgeId}    donor   certificate data for ONE completed donation (must be yours)
//
// Read-only. Needs NO new table: everything is worked out from the donor's pledges
// (Pledges donorId-index) plus the matching needs and organisations.
const db = require('../lib/db');
const { wrap, json, HttpError, notFound } = require('../lib/http');
const { requireUser } = require('../lib/auth');
const { COMPLETED, computeStats, computeBadges, certificateNumber } = require('../lib/badges');

const TIER_LABELS = ['Unverified', 'Tier 1 · Documents checked', 'Tier 2 · Field verified'];

function donorName(event, user) {
  const claims = (event.requestContext.authorizer && event.requestContext.authorizer.claims) || {};
  if (claims.name) return String(claims.name).slice(0, 80);
  const email = user.email || claims.email;
  return email ? String(email).split('@')[0].slice(0, 40) : 'Kind donor';
}

// Looks up needs and orgs once each, even if a donor has many pledges for the same need.
async function enrich(pledges) {
  const needCache = new Map();
  const orgCache = new Map();
  const getNeed = async (id) => {
    if (!needCache.has(id)) needCache.set(id, await db.get('needs', { needId: id }));
    return needCache.get(id);
  };
  const getOrg = async (id) => {
    if (!orgCache.has(id)) orgCache.set(id, await db.get('orgs', { orgId: id }));
    return orgCache.get(id);
  };
  return Promise.all(
    pledges.map(async (pledge) => {
      const need = await getNeed(pledge.needId);
      const org = need ? await getOrg(need.orgId) : null;
      return { pledge, need, org };
    })
  );
}

async function passport(event) {
  const user = requireUser(event, 'donor');
  const pledges = await db.query('pledges', {
    index: 'donorId-index',
    keyCondition: 'donorId = :d',
    values: { ':d': user.sub },
    limit: 200,
  });
  const rows = await enrich(pledges);
  const stats = computeStats(rows);

  const history = rows
    .map(({ pledge, need, org }) => ({
      pledgeId: pledge.pledgeId,
      title: need ? need.title : 'Donation',
      category: need ? need.category : null,
      qty: pledge.qty,
      orgName: org ? org.name : null,
      status: pledge.status,
      createdAt: pledge.createdAt,
      receivedAt: pledge.receivedAt || null,
      hasProof: pledge.status === 'proof_uploaded',
      certificateAvailable: COMPLETED.includes(pledge.status),
      isSample: !!pledge.isSample,
    }))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  // The "first donation" certificate = the earliest completed donation.
  const completed = history
    .filter((h) => h.certificateAvailable)
    .sort((a, b) => String(a.receivedAt).localeCompare(String(b.receivedAt)));

  return json(200, {
    donorName: donorName(event, user),
    stats,
    badges: computeBadges(stats),
    firstCertificatePledgeId: completed.length ? completed[0].pledgeId : null,
    history,
  });
}

async function certificate(event) {
  const user = requireUser(event, 'donor');
  const pledgeId = event.pathParameters && event.pathParameters.pledgeId;
  const pledge = pledgeId ? await db.get('pledges', { pledgeId }) : null;
  // Same message for "not found" and "not yours" so ids cannot be probed.
  if (!pledge || pledge.donorId !== user.sub) throw new HttpError(404, 'PLEDGE_NOT_FOUND', 'Donation not found');
  if (!COMPLETED.includes(pledge.status)) {
    throw new HttpError(409, 'NOT_COMPLETED', 'A certificate is available after the organisation confirms your handoff code');
  }

  const need = await db.get('needs', { needId: pledge.needId });
  const org = need ? await db.get('orgs', { orgId: need.orgId }) : null;
  const verifiedNow = !!org && org.status === 'approved' && (org.tier || 0) >= 1;

  return json(200, {
    certificateNo: certificateNumber(pledge.pledgeId),
    donorName: donorName(event, user),
    itemTitle: need ? need.title : 'Donation',
    category: need ? need.category : null,
    qty: pledge.qty,
    orgName: org ? org.name : null,
    tierLabel: org ? TIER_LABELS[org.tier || 0] : null,
    verifiedNow,
    receivedAt: pledge.receivedAt || null,
    hasProof: pledge.status === 'proof_uploaded',
    isSample: !!pledge.isSample,
    statement: 'This donation was handed over and the handoff code was confirmed by the receiving organisation.',
  });
}

exports.handler = wrap(async (event) => {
  switch (`${event.httpMethod} ${event.resource}`) {
    case 'GET /passport':
      return passport(event);
    case 'GET /passport/certificates/{pledgeId}':
      return certificate(event);
    default:
      throw notFound();
  }
});
