'use strict';

class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

function baseHeaders() {
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': process.env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
  };
}

function json(status, body, extraHeaders = {}) {
  return {
    statusCode: status,
    headers: { ...baseHeaders(), ...extraHeaders },
    body: JSON.stringify(body),
  };
}

// Error format required by the team API contract: { error: 'message', code: 'SHORT_CODE' }
function errorResponse(e) {
  if (e instanceof HttpError) {
    return json(e.status, { error: e.message, code: e.code, ...e.extra });
  }
  console.error('Unhandled error', e);
  return json(500, { error: 'Something went wrong', code: 'INTERNAL' });
}

function parseBody(event) {
  if (!event.body) return {};
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body;
    const value = JSON.parse(raw);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new Error('not an object');
    }
    return value;
  } catch (e) {
    throw new HttpError(400, 'BAD_JSON', 'Request body must be a JSON object');
  }
}

// Wraps a handler: CORS preflight, error mapping.
function wrap(fn) {
  return async (event) => {
    try {
      if (event.httpMethod === 'OPTIONS') {
        return { statusCode: 200, headers: baseHeaders(), body: '' };
      }
      return await fn(event);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

function notFound() {
  return new HttpError(404, 'NOT_FOUND', 'Route not found');
}

module.exports = { HttpError, json, errorResponse, parseBody, wrap, notFound };
