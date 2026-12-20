'use strict';
// POST /collectors                       org (tier 1+)  create collector card + QR
// GET  /collectors                       org            list my cards
// GET  /collectors/{collectorId}/qr      org | admin    QR image (data URL) for a card
// POST /collectors/{collectorId}/revoke  org (owner) | admin
const crypto = require('crypto');
const QRCode = require('qrcode');
const db = require('../lib/db');
const orgsLib = require('../lib/orgs');
const { wrap, json, parseBody, HttpError, notFound } = require('../lib/http');
const { requireUser } = require('../lib/auth');
const v = require('../lib/validate');

function verifyUrl(collectorId) {
  const base = (process.env.VERIFY_BASE_URL || '').replace(/\/$/, '');
  return `${base}/verify/${collectorId}`;
}

const present = (c) => ({
  collectorId: c.collectorId,
  name: c.name,
  validUntil: c.validUntil,
  status: c.status,
  createdAt: c.createdAt,
  verifyUrl: verifyUrl(c.collectorId),
});

async function qrFor(collectorId) {
  return QRCode.toDataURL(verifyUrl(collectorId), { margin: 2, width: 512, errorCorrectionLevel: 'M' });
}

async function create(event) {
  const user = requireUser(event, 'org');
  const org = await orgsLib.getOwnedOrg(user.sub);
  orgsLib.requireVerified(org, 1);

  const body = parseBody(event);
  const name = v.str(body.name, 'name', { min: 2, max: 80 });
  const validDays = body.validDays === undefined ? 90 : v.int(body.validDays, 'validDays', { min: 1, max: 365 });

  const now = new Date();
  const item = {
    collectorId: crypto.randomUUID(),
    orgId: org.orgId,
    name,
    validUntil: new Date(now.getTime() + validDays * 86400000).toISOString(),
    status: 'active',
    createdAt: now.toISOString(),
    createdBy: user.sub,
    isSample: !!org.isSample,
  };
  await db.put('collectors', item, { condition: 'attribute_not_exists(collectorId)' });
  return json(201, { collector: present(item), qrDataUrl: await qrFor(item.collectorId) });
}

async function list(event) {
  const user = requireUser(event, 'org');
  const org = await orgsLib.getOwnedOrg(user.sub);
  const items = await db.query('collectors', {
    index: 'orgId-index',
    keyCondition: 'orgId = :o',
    values: { ':o': org.orgId },
  });
  items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return json(200, { collectors: items.map(present) });
}

async function loadAuthorised(event, user) {
  const id = event.pathParameters && event.pathParameters.collectorId;
  const collector = id ? await db.get('collectors', { collectorId: id }) : null;
  if (!collector) throw new HttpError(404, 'COLLECTOR_NOT_FOUND', 'Collector card not found');
  if (!user.groups.includes('admin')) {
    const org = await orgsLib.getOwnedOrg(user.sub);
    if (org.orgId !== collector.orgId) {
      throw new HttpError(403, 'FORBIDDEN', 'This card belongs to a different organisation');
    }
  }
  return collector;
}

async function qr(event) {
  const user = requireUser(event, 'org', 'admin');
  const collector = await loadAuthorised(event, user);
  return json(200, { verifyUrl: verifyUrl(collector.collectorId), qrDataUrl: await qrFor(collector.collectorId) });
}

async function revoke(event) {
  const user = requireUser(event, 'org', 'admin');
  const collector = await loadAuthorised(event, user);
  try {
    const updated = await db.update('collectors', { collectorId: collector.collectorId }, {
      update: 'SET #s = :r, revokedAt = :t, revokedBy = :u',
      condition: 'attribute_exists(collectorId)',
      names: { '#s': 'status' },
      values: { ':r': 'revoked', ':t': new Date().toISOString(), ':u': user.sub },
    });
    return json(200, { collector: present(updated) });
  } catch (e) {
    if (db.isConditionFailed(e)) throw new HttpError(404, 'COLLECTOR_NOT_FOUND', 'Collector card not found');
    throw e;
  }
}

exports.handler = wrap(async (event) => {
  switch (`${event.httpMethod} ${event.resource}`) {
    case 'POST /collectors':
      return create(event);
    case 'GET /collectors':
      return list(event);
    case 'GET /collectors/{collectorId}/qr':
      return qr(event);
    case 'POST /collectors/{collectorId}/revoke':
      return revoke(event);
    default:
      throw notFound();
  }
});
