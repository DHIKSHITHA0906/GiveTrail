'use strict';
const db = require('./db');
const { HttpError } = require('./http');

// Finds the organisation owned by this Cognito user (needs the ownerUserId-index GSI).
async function getOwnedOrg(userSub) {
  const items = await db.query('orgs', {
    index: 'ownerUserId-index',
    keyCondition: 'ownerUserId = :u',
    values: { ':u': userSub },
    limit: 1,
  });
  if (!items.length) {
    throw new HttpError(403, 'NO_ORG', 'No organisation is registered for this account');
  }
  return items[0];
}

// Tier 1+ and approved by an admin.
function requireVerified(org, minTier = 1) {
  if (org.status !== 'approved' || (org.tier || 0) < minTier) {
    throw new HttpError(403, 'ORG_NOT_VERIFIED', `This action needs a verified organisation (Tier ${minTier} or higher)`);
  }
}

// Fields that are safe to show to anyone.
function publicOrg(org) {
  return {
    orgId: org.orgId,
    name: org.name,
    type: org.type,
    city: org.city,
    tier: org.tier || 0,
    isSample: !!org.isSample,
  };
}

module.exports = { getOwnedOrg, requireVerified, publicOrg };
