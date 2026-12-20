'use strict';
// GET /verify/{collectorId}   (PUBLIC, no login)
// Donor scans a collector's QR code and sees whether the card is real.
// We only ever say VALID / EXPIRED / REVOKED / NOT_VERIFIED. We never call anyone a fraud.
const db = require('../lib/db');
const { wrap, json } = require('../lib/http');

const ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;
const TIER_LABELS = ['Unverified', 'Tier 1 · Documents checked', 'Tier 2 · Field verified'];

const MESSAGES = {
  VALID: 'This card is valid. Check that the name on the card matches the person in front of you.',
  EXPIRED: 'This card has expired. Please ask the organisation for a current card.',
  REVOKED: 'This card is no longer valid. Please do not hand over items. Contact the organisation directly.',
  NOT_VERIFIED:
    'We could not verify this card. Please do not hand over items. Ask the organisation to confirm directly, or donate to a verified organisation on the needs board.',
};

function computeCardResult(collector, org, now = new Date()) {
  if (!collector || !org) return 'NOT_VERIFIED';
  // The organisation itself must be approved and at least Tier 1.
  if (org.status !== 'approved' || !((org.tier || 0) >= 1)) return 'NOT_VERIFIED';
  if (collector.status === 'revoked') return 'REVOKED';
  if (collector.status !== 'active') return 'NOT_VERIFIED';
  const until = Date.parse(collector.validUntil);
  if (!Number.isFinite(until) || until < now.getTime()) return 'EXPIRED';
  return 'VALID';
}

function buildPayload(result, collector, org, now) {
  const payload = { result, message: MESSAGES[result], checkedAt: now.toISOString() };
  if (result === 'NOT_VERIFIED') return payload; // reveal nothing about unknown cards
  payload.orgName = org.name;
  payload.tier = org.tier || 0;
  payload.tierLabel = TIER_LABELS[org.tier || 0];
  payload.isSample = !!(org.isSample || collector.isSample);
  if (result === 'VALID') {
    payload.collectorName = collector.name;
    payload.validUntil = collector.validUntil;
  }
  return payload;
}

exports.computeCardResult = computeCardResult;

exports.handler = wrap(async (event) => {
  const now = new Date();
  const headers = { 'Cache-Control': 'no-store' };
  const id = event.pathParameters && event.pathParameters.collectorId;

  if (!id || !ID_PATTERN.test(id)) {
    return json(200, buildPayload('NOT_VERIFIED', null, null, now), headers);
  }

  const collector = await db.get('collectors', { collectorId: id });
  const org = collector ? await db.get('orgs', { orgId: collector.orgId }) : null;
  const result = computeCardResult(collector, org, now);
  return json(200, buildPayload(result, collector, org, now), headers);
});
