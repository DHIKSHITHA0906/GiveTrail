'use strict';

const crypto = require('crypto');
const db = require('../lib/db');
const { wrap, json, parseBody, HttpError, notFound } = require('../lib/http');
const { requireUser } = require('../lib/auth');
const orgsLib = require('../lib/orgs');
const v = require('../lib/validate');

async function createNeed(event) {
  const user = requireUser(event, 'org');
  const org = await orgsLib.getOwnedOrg(user.sub);
  orgsLib.requireVerified(org, 1);

  const body = parseBody(event);
  const needed = v.int(body.needed, 'needed', { min: 1, max: 100000 });

  const need = {
    needId: crypto.randomUUID(),
    orgId: org.orgId,
    city: org.city,
    category: v.str(body.category, 'category', { min: 2, max: 40 }).toLowerCase(),
    title: v.str(body.title, 'title', { min: 3, max: 120 }),
    needed,
    remaining: needed,
    received: 0,
    priority: body.priority === undefined
      ? 0
      : v.int(body.priority, 'priority', { min: 0, max: 100 }),
    status: 'open',
    createdAt: new Date().toISOString(),
    isSample: !!org.isSample,
  };

  await db.put('needs', need, {
    condition: 'attribute_not_exists(needId)',
  });

  return json(201, { need });
}

async function listNeeds(event) {
  const params = event.queryStringParameters || {};
  const city = params.city
    ? v.str(params.city, 'city', { min: 2, max: 60 })
    : undefined;

  const options = {
    filter: '#s = :open AND remaining > :zero',
    names: { '#s': 'status' },
    values: { ':open': 'open', ':zero': 0 },
  };

  let needs;

  if (city) {
    needs = await db.query('needs', {
      index: 'city-index',
      keyCondition: 'city = :city',
      filter: options.filter,
      names: options.names,
      values: { ...options.values, ':city': city },
    });
  } else {
    needs = await db.scan('needs', options);
  }

  needs.sort((a, b) =>
    (b.priority || 0) - (a.priority || 0) ||
    String(b.createdAt).localeCompare(String(a.createdAt))
  );

  return json(200, { needs });
}

exports.handler = wrap(async (event) => {
  switch (`${event.httpMethod} ${event.resource}`) {
    case 'POST /needs':
      return createNeed(event);
    case 'GET /needs':
      return listNeeds(event);
    default:
      throw notFound();
  }
});
