'use strict';
// POST /pledges/{pledgeId}/proof/upload-url   org   presigned S3 PUT URL for the photo
// POST /pledges/{pledgeId}/proof              org   record the proof (s3Key, lat, lng, imageHash)
// GET  /pledges/{pledgeId}/proof              donor | org | admin   view proof (presigned GET URL)
//
// Rules: proof is only allowed after the handoff code was confirmed (pledge.status === 'received').
// takenAt is set by the SERVER. The phone's own timestamp is stored separately as clientTakenAt.
const crypto = require('crypto');
const db = require('../lib/db');
const s3 = require('../lib/s3');
const orgsLib = require('../lib/orgs');
const { wrap, json, parseBody, HttpError, notFound } = require('../lib/http');
const { requireUser } = require('../lib/auth');
const v = require('../lib/validate');

const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_BYTES = 10 * 1024 * 1024;
const HASH_PATTERN = /^[a-f0-9]{16,128}$/i;

async function loadPledge(event) {
  const pledgeId = event.pathParameters && event.pathParameters.pledgeId;
  const pledge = pledgeId ? await db.get('pledges', { pledgeId }) : null;
  if (!pledge) throw new HttpError(404, 'PLEDGE_NOT_FOUND', 'Pledge not found');
  const need = await db.get('needs', { needId: pledge.needId });
  if (!need) throw new HttpError(404, 'NEED_NOT_FOUND', 'The need for this pledge no longer exists');
  return { pledge, need };
}

async function requireOwningOrg(user, need) {
  const org = await orgsLib.getOwnedOrg(user.sub);
  if (org.orgId !== need.orgId) {
    throw new HttpError(403, 'FORBIDDEN', 'This pledge belongs to a different organisation');
  }
  return org;
}

async function uploadUrl(event) {
  const user = requireUser(event, 'org');
  const { pledge, need } = await loadPledge(event);
  await requireOwningOrg(user, need);
  if (pledge.status !== 'received') {
    throw new HttpError(409, 'NOT_RECEIVED', 'Confirm the handoff code first, then upload the proof photo');
  }
  const body = parseBody(event);
  const contentType = v.oneOf(body.contentType || 'image/jpeg', 'contentType', Object.keys(IMAGE_TYPES));
  const key = `proofs/${pledge.pledgeId}/${crypto.randomUUID()}.${IMAGE_TYPES[contentType]}`;
  const url = await s3.presignPut('proofs', key, contentType);
  return json(200, { uploadUrl: url, s3Key: key, contentType, expiresInSeconds: 300, maxBytes: MAX_BYTES });
}

async function record(event) {
  const user = requireUser(event, 'org');
  const { pledge, need } = await loadPledge(event);
  await requireOwningOrg(user, need);

  if (pledge.status === 'proof_uploaded') {
    throw new HttpError(409, 'PROOF_EXISTS', 'A proof photo was already uploaded for this pledge');
  }
  if (pledge.status !== 'received') {
    throw new HttpError(409, 'NOT_RECEIVED', 'Confirm the handoff code first, then upload the proof photo');
  }

  const body = parseBody(event);
  const s3Key = v.str(body.s3Key, 'S3 key', { min: 10, max: 300 });
  if (!s3Key.startsWith(`proofs/${pledge.pledgeId}/`)) {
    throw new HttpError(400, 'BAD_KEY', 'That upload does not belong to this pledge');
  }
  const imageHash = v.str(body.imageHash, 'imageHash', { min: 16, max: 128 });
  if (!HASH_PATTERN.test(imageHash)) throw new HttpError(400, 'INVALID_FIELD', 'imageHash must be a hex string');

  // Location is optional, but latitude and longitude must come together.
  let lat;
  let lng;
  if (body.lat !== undefined || body.lng !== undefined) {
    lat = v.num(body.lat, 'lat', { min: -90, max: 90 });
    lng = v.num(body.lng, 'lng', { min: -180, max: 180 });
  }
  const clientTakenAt = typeof body.clientTakenAt === 'string' ? body.clientTakenAt.slice(0, 40) : undefined;

  // The file must really be in S3, be an image, and not be huge.
  const meta = await s3.head('proofs', s3Key);
  if (!meta) throw new HttpError(400, 'UPLOAD_MISSING', 'The photo was not uploaded. Upload it first, then record it');
  if (!String(meta.ContentType || '').startsWith('image/')) throw new HttpError(400, 'NOT_IMAGE', 'Only image files are allowed');
  if ((meta.ContentLength || 0) > MAX_BYTES) throw new HttpError(400, 'TOO_LARGE', 'Photo is larger than 10 MB');

  // Duplicate check: the same photo file reused for a different pledge. Exact-file match only.
  if (process.env.DUPLICATE_CHECK !== 'off') {
    const same = await db.query('proofs', {
      index: 'imageHash-index',
      keyCondition: 'imageHash = :h',
      values: { ':h': imageHash.toLowerCase() },
      limit: 5,
    });
    if (same.some((p) => p.pledgeId !== pledge.pledgeId)) {
      throw new HttpError(409, 'DUPLICATE_PHOTO', 'This exact photo was already used for another pledge. Please take a new photo');
    }
  }

  const now = new Date().toISOString();
  const proof = {
    proofId: crypto.randomUUID(),
    pledgeId: pledge.pledgeId,
    orgId: need.orgId,
    s3Key,
    imageHash: imageHash.toLowerCase(),
    lat,
    lng,
    takenAt: now,
    clientTakenAt,
    locationRecorded: lat !== undefined,
    isSample: !!pledge.isSample,
  };

  try {
    await db.transact([
      {
        Put: {
          TableName: db.tableName('proofs'),
          Item: proof,
          ConditionExpression: 'attribute_not_exists(proofId)',
        },
      },
      {
        Update: {
          TableName: db.tableName('pledges'),
          Key: { pledgeId: pledge.pledgeId },
          UpdateExpression: 'SET #s = :pu, proofId = :pid, proofAt = :t',
          ConditionExpression: '#s = :rec',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':pu': 'proof_uploaded', ':rec': 'received', ':pid': proof.proofId, ':t': now },
        },
      },
    ]);
  } catch (e) {
    if (db.isTxCanceled(e)) throw new HttpError(409, 'PROOF_CONFLICT', 'This pledge changed while saving. Refresh and try again');
    throw e;
  }
  return json(201, { proof: { proofId: proof.proofId, takenAt: proof.takenAt, lat, lng, locationRecorded: proof.locationRecorded } });
}

async function view(event) {
  const user = requireUser(event, 'donor', 'org', 'admin');
  const { pledge, need } = await loadPledge(event);

  const isAdmin = user.groups.includes('admin');
  const isDonor = pledge.donorId === user.sub;
  let isOrg = false;
  if (!isAdmin && !isDonor && user.groups.includes('org')) {
    isOrg = (await orgsLib.getOwnedOrg(user.sub)).orgId === need.orgId;
  }
  if (!isAdmin && !isDonor && !isOrg) throw new HttpError(403, 'FORBIDDEN', 'You cannot view this proof');

  if (!pledge.proofId) throw new HttpError(404, 'NO_PROOF', 'No proof photo has been uploaded yet');
  const proof = await db.get('proofs', { proofId: pledge.proofId });
  if (!proof) throw new HttpError(404, 'NO_PROOF', 'No proof photo has been uploaded yet');

  return json(200, {
    proofId: proof.proofId,
    takenAt: proof.takenAt,
    lat: proof.lat,
    lng: proof.lng,
    locationRecorded: !!proof.locationRecorded,
    isSample: !!proof.isSample,
    imageUrl: await s3.presignGet('proofs', proof.s3Key, 300),
    expiresInSeconds: 300,
  });
}

exports.handler = wrap(async (event) => {
  switch (`${event.httpMethod} ${event.resource}`) {
    case 'POST /pledges/{pledgeId}/proof/upload-url':
      return uploadUrl(event);
    case 'POST /pledges/{pledgeId}/proof':
      return record(event);
    case 'GET /pledges/{pledgeId}/proof':
      return view(event);
    default:
      throw notFound();
  }
});
