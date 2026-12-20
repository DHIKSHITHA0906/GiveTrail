'use strict';
// GET   /admin/orgs?status=pending      admin  review queue
// PATCH /admin/orgs/{orgId}/tier        admin  approve/reject organisation
// GET   /admin/orgs/{orgId}/docs        admin  presigned document links
// POST  /admin/run-cold-check           admin  report stale or inconsistent needs

const db = require('../lib/db');
const s3 = require('../lib/s3');
const { wrap, json, parseBody, HttpError, notFound } = require('../lib/http');
const { requireUser } = require('../lib/auth');
const v = require('../lib/validate');

const STATUSES = ['pending', 'approved', 'rejected'];
const STALE_DAYS = 30;

async function listOrgs(event) {
  requireUser(event, 'admin');
  const status = (event.queryStringParameters && event.queryStringParameters.status) || 'pending';
  v.oneOf(status, 'status', STATUSES);
  const items = await db.scan('orgs', {
    filter: '#s = :s',
    names: { '#s': 'status' },
    values: { ':s': status },
  });
  items.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  return json(200, { orgs: items });
}

async function setTier(event) {
  const admin = requireUser(event, 'admin');
  const orgId = event.pathParameters && event.pathParameters.orgId;
  const body = parseBody(event);
  const tier = v.int(body.tier, 'tier', { min: 0, max: 2 });

  const status = tier >= 1 ? 'approved' : body.reject === true ? 'rejected' : 'pending';
  try {
    const org = await db.update('orgs', { orgId }, {
      update: 'SET tier = :t, #s = :s, reviewedBy = :a, reviewedAt = :at',
      condition: 'attribute_exists(orgId)',
      names: { '#s': 'status' },
      values: { ':t': tier, ':s': status, ':a': admin.sub, ':at': new Date().toISOString() },
    });
    return json(200, { org });
  } catch (e) {
    if (db.isConditionFailed(e)) throw new HttpError(404, 'ORG_NOT_FOUND', 'Organisation not found');
    throw e;
  }
}

async function viewDocs(event) {
  requireUser(event, 'admin');
  const orgId = event.pathParameters && event.pathParameters.orgId;
  const org = orgId ? await db.get('orgs', { orgId }) : null;
  if (!org) throw new HttpError(404, 'ORG_NOT_FOUND', 'Organisation not found');
  const docs = await Promise.all(
    (org.docKeys || []).map(async (d) => ({
      fileName: d.fileName,
      contentType: d.contentType,
      addedAt: d.addedAt,
      url: await s3.presignGet('docs', d.key, 300),
    }))
  );
  return json(200, { orgId, docs, expiresInSeconds: 300 });
}

async function runColdCheck(event) {
  requireUser(event, 'admin');

  const now = Date.now();
  const cutoff = now - STALE_DAYS * 24 * 60 * 60 * 1000;
  const needs = await db.scan('needs');
  const flags = [];

  for (const need of needs) {
    const reasons = [];
    const needed = Number(need.needed);
    const remaining = Number(need.remaining);
    const received = Number(need.received);

    if (!Number.isFinite(needed) || needed <= 0) {
      reasons.push('INVALID_NEEDED_QUANTITY');
    }
    if (!Number.isFinite(remaining) || remaining < 0) {
      reasons.push('INVALID_REMAINING_QUANTITY');
    }
    if (!Number.isFinite(received) || received < 0) {
      reasons.push('INVALID_RECEIVED_QUANTITY');
    }
    if (
      Number.isFinite(needed) &&
      Number.isFinite(remaining) &&
      remaining > needed
    ) {
      reasons.push('REMAINING_EXCEEDS_NEEDED');
    }
    if (
      Number.isFinite(needed) &&
      Number.isFinite(received) &&
      received > needed
    ) {
      reasons.push('RECEIVED_EXCEEDS_NEEDED');
    }

    const createdAt = Date.parse(need.createdAt || '');
    if (!Number.isFinite(createdAt)) {
      reasons.push('INVALID_CREATED_AT');
    } else if (need.status === 'open' && createdAt < cutoff) {
      reasons.push('STALE_OPEN_NEED');
    }

    if (need.status === 'open' && remaining === 0) {
      reasons.push('OPEN_WITH_NO_REMAINING');
    }

    if (reasons.length) {
      flags.push({
        needId: need.needId,
        orgId: need.orgId,
        title: need.title,
        status: need.status,
        reasons,
      });
    }
  }

  return json(200, {
    checkedAt: new Date(now).toISOString(),
    staleThresholdDays: STALE_DAYS,
    totalNeedsChecked: needs.length,
    flaggedCount: flags.length,
    flags,
    modifiedRecords: 0,
  });
}

exports.handler = wrap(async (event) => {
  switch (`${event.httpMethod} ${event.resource}`) {
    case 'GET /admin/orgs':
      return listOrgs(event);
    case 'PATCH /admin/orgs/{orgId}/tier':
      return setTier(event);
    case 'GET /admin/orgs/{orgId}/docs':
      return viewDocs(event);
    case 'POST /admin/run-cold-check':
      return runColdCheck(event);
    default:
      throw notFound();
  }
});
