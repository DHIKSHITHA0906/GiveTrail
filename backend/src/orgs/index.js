'use strict';
// POST /orgs                       org     register organisation (starts at Tier 0, pending)
// GET  /orgs?city=                 public  verified organisations only
// GET  /orgs/mine                  org     my organisation (full record without internals)
// POST /orgs/{orgId}/docs/upload-url   org (owner)  presigned S3 URL for a registration document
//
// NOTE: POST /orgs and GET /orgs are tiny. Tell Person A you have them so nobody builds them twice.
const crypto = require('crypto');
const db = require('../lib/db');
const s3 = require('../lib/s3');
const orgsLib = require('../lib/orgs');
const { wrap, json, parseBody, HttpError, notFound } = require('../lib/http');
const { requireUser } = require('../lib/auth');
const v = require('../lib/validate');

const ORG_TYPES = ['orphanage', 'shelter', 'elder_care', 'school', 'other'];
const DOC_TYPES = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };
const MAX_DOCS = 10;

async function register(event) {
  const user = requireUser(event, 'org');
  const body = parseBody(event);

  const existing = await db.query('orgs', {
    index: 'ownerUserId-index',
    keyCondition: 'ownerUserId = :u',
    values: { ':u': user.sub },
    limit: 1,
  });
  if (existing.length) {
    throw new HttpError(409, 'ORG_EXISTS', 'This account already has an organisation', { orgId: existing[0].orgId });
  }

  const org = {
    orgId: crypto.randomUUID(),
    name: v.str(body.name, 'name', { min: 3, max: 120 }),
    type: v.oneOf(body.type, 'type', ORG_TYPES),
    city: v.str(body.city, 'city', { min: 2, max: 60 }),
    regNumber: v.str(body.regNumber, 'regNumber', { min: 3, max: 60 }),
    darpanId: v.optStr(body.darpanId, 'darpanId', { min: 3, max: 40 }),
    tier: 0,
    status: 'pending',
    ownerUserId: user.sub,
    docKeys: [],
    createdAt: new Date().toISOString(),
    isSample: process.env.MARK_NEW_ORGS_AS_SAMPLE !== 'false',
  };
  await db.put('orgs', org, { condition: 'attribute_not_exists(orgId)' });
  return json(201, { org });
}

async function listPublic(event) {
  const city = event.queryStringParameters && event.queryStringParameters.city;
  const items = await db.scan('orgs', {
    filter: '#s = :a AND tier >= :t' + (city ? ' AND city = :c' : ''),
    names: { '#s': 'status' },
    values: { ':a': 'approved', ':t': 1, ...(city ? { ':c': city } : {}) },
  });
  items.sort((a, b) => (b.tier || 0) - (a.tier || 0) || String(a.name).localeCompare(String(b.name)));
  return json(200, { orgs: items.map(orgsLib.publicOrg) });
}

async function mine(event) {
  const user = requireUser(event, 'org');
  const org = await orgsLib.getOwnedOrg(user.sub);
  return json(200, { org });
}

async function docUploadUrl(event) {
  const user = requireUser(event, 'org');
  const org = await orgsLib.getOwnedOrg(user.sub);
  const orgId = event.pathParameters && event.pathParameters.orgId;
  if (org.orgId !== orgId) throw new HttpError(403, 'FORBIDDEN', 'You can only upload documents for your own organisation');

  const body = parseBody(event);
  const contentType = v.oneOf(body.contentType, 'contentType', Object.keys(DOC_TYPES));
  const fileName = v.str(body.fileName, 'fileName', { min: 1, max: 120 });

  const key = `docs/${org.orgId}/${crypto.randomUUID()}.${DOC_TYPES[contentType]}`;
  const entry = { key, fileName, contentType, addedAt: new Date().toISOString() };

  try {
    await db.update('orgs', { orgId: org.orgId }, {
      update: 'SET docKeys = list_append(if_not_exists(docKeys, :empty), :new)',
      condition: 'attribute_not_exists(docKeys) OR size(docKeys) < :max',
      values: { ':empty': [], ':new': [entry], ':max': MAX_DOCS },
    });
  } catch (e) {
    if (db.isConditionFailed(e)) throw new HttpError(409, 'TOO_MANY_DOCS', `You can upload up to ${MAX_DOCS} documents`);
    throw e;
  }
  const uploadUrl = await s3.presignPut('docs', key, contentType);
  return json(200, { uploadUrl, s3Key: key, contentType, expiresInSeconds: 300 });
}

exports.handler = wrap(async (event) => {
  switch (`${event.httpMethod} ${event.resource}`) {
    case 'POST /orgs':
      return register(event);
    case 'GET /orgs':
      return listPublic(event);
    case 'GET /orgs/mine':
      return mine(event);
    case 'POST /orgs/{orgId}/docs/upload-url':
      return docUploadUrl(event);
    default:
      throw notFound();
  }
});
