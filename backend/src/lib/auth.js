'use strict';
const { HttpError } = require('./http');

// API Gateway's Cognito authorizer puts the verified token claims here.
// "cognito:groups" arrives as a string such as "org" or "[org admin]".
function parseGroups(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(String);
  return String(raw)
    .replace(/^\[|\]$/g, '')
    .split(/[,\s]+/)
    .filter(Boolean);
}

function getUser(event) {
  const claims = event.requestContext && event.requestContext.authorizer && event.requestContext.authorizer.claims;
  if (!claims || !claims.sub) return null;
  return {
    sub: claims.sub,
    email: claims.email || null,
    groups: parseGroups(claims['cognito:groups']),
  };
}

// requireUser(event, 'org', 'admin') -> user must be in at least one listed group.
function requireUser(event, ...allowedGroups) {
  const user = getUser(event);
  if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Please log in');
  if (allowedGroups.length && !allowedGroups.some((g) => user.groups.includes(g))) {
    throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this action');
  }
  return user;
}

module.exports = { parseGroups, getUser, requireUser };
