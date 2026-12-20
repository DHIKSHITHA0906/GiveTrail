'use strict';

const crypto = require('crypto');
const db = require('../lib/db');
const orgsLib = require('../lib/orgs');
const { wrap, json, parseBody, HttpError, notFound } = require('../lib/http');
const { requireUser } = require('../lib/auth');
const v = require('../lib/validate');

async function createPledge(event) {
  const user = requireUser(event, 'donor');
  const needId = event.pathParameters && event.pathParameters.needId;
  const need = needId ? await db.get('needs', { needId }) : null;

  if (!need) throw new HttpError(404, 'NEED_NOT_FOUND', 'Need not found');

  const body = parseBody(event);
  const qty = v.int(body.qty, 'qty', { min: 1, max: 100000 });

  if (need.status !== 'open') {
    throw new HttpError(409, 'NEED_CLOSED', 'This donation need is closed');
  }

  const pledge = {
    pledgeId: crypto.randomUUID(),
    needId,
    donorId: user.sub,
    qty,
    code: String(crypto.randomInt(100000, 1000000)),
    status: 'pledged',
    createdAt: new Date().toISOString(),
    isSample: !!need.isSample,
  };

  try {
    await db.transact([
      {
        Update: {
          TableName: db.tableName('needs'),
          Key: { needId },
          UpdateExpression: 'SET remaining = remaining - :q',
          ConditionExpression: '#s = :open AND remaining >= :q',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':q': qty, ':open': 'open' },
        },
      },
      {
        Put: {
          TableName: db.tableName('pledges'),
          Item: pledge,
          ConditionExpression: 'attribute_not_exists(pledgeId)',
        },
      },
    ]);
  } catch (e) {
    if (db.isTxCanceled(e)) {
      const latest = await db.get('needs', { needId });
      if (!latest || latest.status !== 'open') {
        throw new HttpError(409, 'NEED_CLOSED', 'This donation need is closed');
      }
      const available = latest.remaining || 0;
      if (available < qty) {
        throw new HttpError(409, 'NOT_ENOUGH_LEFT', `Only ${available} left`, {
          remaining: available,
        });
      }
      throw new HttpError(409, 'PLEDGE_CONFLICT', 'Could not save the pledge. Please try again');
    }
    throw e;
  }

  return json(201, { pledge });
}

async function mine(event) {
  const user = requireUser(event, 'donor');

  const pledges = await db.query('pledges', {
    index: 'donorId-index',
    keyCondition: 'donorId = :d',
    values: { ':d': user.sub },
  });

  pledges.sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt))
  );

  return json(200, { pledges });
}

async function orgPledges(event) {
  const user = requireUser(event, 'org');
  const org = await orgsLib.getOwnedOrg(user.sub);

  const needs = await db.scan('needs', {
    filter: 'orgId = :o',
    values: { ':o': org.orgId },
  });

  const results = await Promise.all(
    needs.map(async (need) => {
      const pledges = await db.query('pledges', {
        index: 'needId-index',
        keyCondition: 'needId = :n',
        values: { ':n': need.needId },
      });

      return pledges.map((pledge) => ({
        ...pledge,
        need: {
          needId: need.needId,
          title: need.title,
          category: need.category,
          city: need.city,
        },
      }));
    })
  );

  const pledges = results.flat().sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt))
  );

  return json(200, { pledges });
}

async function confirm(event) {
  const user = requireUser(event, 'org');
  const pledgeId = event.pathParameters && event.pathParameters.pledgeId;
  const pledge = pledgeId ? await db.get('pledges', { pledgeId }) : null;

  if (!pledge) throw new HttpError(404, 'PLEDGE_NOT_FOUND', 'Pledge not found');

  const need = await db.get('needs', { needId: pledge.needId });
  if (!need) throw new HttpError(404, 'NEED_NOT_FOUND', 'Need not found');

  const org = await orgsLib.getOwnedOrg(user.sub);
  if (org.orgId !== need.orgId) {
    throw new HttpError(403, 'FORBIDDEN', 'This pledge belongs to a different organisation');
  }

  if (pledge.status !== 'pledged') {
    throw new HttpError(409, 'ALREADY_CONFIRMED', 'This pledge has already been confirmed or completed');
  }

  const body = parseBody(event);
  const code = v.str(body.code, 'code', { min: 6, max: 6 });

  if (!/^\d{6}$/.test(code)) {
    throw new HttpError(400, 'INVALID_CODE', 'Handoff code must contain six digits');
  }

  if (code !== pledge.code) {
    throw new HttpError(400, 'WRONG_CODE', 'Incorrect handoff code');
  }

  const now = new Date().toISOString();

  try {
    await db.transact([
      {
        Update: {
          TableName: db.tableName('needs'),
          Key: { needId: need.needId },
          UpdateExpression: 'SET received = if_not_exists(received, :zero) + :q',
          ExpressionAttributeValues: {
            ':zero': 0,
            ':q': pledge.qty,
          },
        },
      },
      {
        Update: {
          TableName: db.tableName('pledges'),
          Key: { pledgeId },
          UpdateExpression: 'SET #s = :received, receivedAt = :t',
          ConditionExpression: '#s = :pledged AND #c = :code',
          ExpressionAttributeNames: {
            '#s': 'status',
            '#c': 'code',
          },
          ExpressionAttributeValues: {
            ':received': 'received',
            ':pledged': 'pledged',
            ':code': code,
            ':t': now,
          },
        },
      },
    ]);
  } catch (e) {
    if (db.isTxCanceled(e)) {
      throw new HttpError(409, 'CONFIRM_CONFLICT', 'This pledge changed while confirming. Refresh and try again');
    }
    throw e;
  }

  return json(200, {
    message: 'Handoff confirmed successfully',
    pledge: {
      pledgeId,
      needId: need.needId,
      qty: pledge.qty,
      status: 'received',
      receivedAt: now,
    },
  });
}

exports.handler = wrap(async (event) => {
  switch (`${event.httpMethod} ${event.resource}`) {
    case 'POST /needs/{needId}/pledge':
      return createPledge(event);
    case 'GET /pledges/mine':
      return mine(event);
    case 'POST /pledges/{pledgeId}/confirm':
      return confirm(event);
    case 'GET /pledges/org':
      return orgPledges(event);
    default:
      throw notFound();
  }
});
