'use strict';
// Minimal helpers: build API Gateway events and swap out db / s3 functions for fakes.
const db = require('../src/lib/db');
const s3 = require('../src/lib/s3');

process.env.ORGS_TABLE = 'orgs-t';
process.env.COLLECTORS_TABLE = 'collectors-t';
process.env.NEEDS_TABLE = 'needs-t';
process.env.PLEDGES_TABLE = 'pledges-t';
process.env.PROOFS_TABLE = 'proofs-t';
process.env.VERIFY_BASE_URL = 'https://app.example.test';

function event({ method = 'GET', resource, params, body, user, query } = {}) {
  const claims = user ? { sub: user.sub, 'cognito:groups': user.groups ? `[${user.groups.join(' ')}]` : undefined } : undefined;
  return {
    httpMethod: method,
    resource,
    pathParameters: params || null,
    queryStringParameters: query || null,
    body: body === undefined ? null : JSON.stringify(body),
    requestContext: { authorizer: claims ? { claims } : undefined },
  };
}

const originals = [];
function stub(target, name, fn) {
  originals.push([target, name, target[name]]);
  target[name] = fn;
}
function restore() {
  while (originals.length) {
    const [target, name, fn] = originals.pop();
    target[name] = fn;
  }
}
const parse = (res) => JSON.parse(res.body);

module.exports = { db, s3, event, stub, restore, parse };
