'use strict';
const { HttpError } = require('./http');

const bad = (message) => new HttpError(400, 'INVALID_FIELD', message);

function str(value, name, { min = 1, max = 200 } = {}) {
  if (typeof value !== 'string') throw bad(`${name} is required`);
  const t = value.trim();
  if (t.length < min || t.length > max) throw bad(`${name} must be ${min} to ${max} characters`);
  return t;
}

function optStr(value, name, opts) {
  if (value === undefined || value === null || value === '') return undefined;
  return str(value, name, opts);
}

function int(value, name, { min, max }) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${name} must be a whole number from ${min} to ${max}`);
  return n;
}

function num(value, name, { min, max }) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) {
    throw bad(`${name} must be a number from ${min} to ${max}`);
  }
  return n;
}

function oneOf(value, name, allowed) {
  if (!allowed.includes(value)) throw bad(`${name} must be one of: ${allowed.join(', ')}`);
  return value;
}

module.exports = { str, optStr, int, num, oneOf };
