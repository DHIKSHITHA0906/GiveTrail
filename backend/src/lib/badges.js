'use strict';
// Pure functions: turn a donor's pledges into stats + badges. No database calls, easy to test.
// "Completed donation" = the organisation confirmed the handoff code (status received or proof_uploaded).

const COMPLETED = ['received', 'proof_uploaded'];
const WARM_CATEGORIES = ['blankets', 'clothes'];

// rows: [{ pledge, need, org }]  (need and org may be null if they were deleted)
function computeStats(rows) {
  const done = rows.filter((r) => COMPLETED.includes(r.pledge.status));
  const orgIds = new Set(done.map((r) => r.pledge.orgId || (r.need && r.need.orgId)).filter(Boolean));
  return {
    completedDonations: done.length,
    totalItems: done.reduce((s, r) => s + (r.pledge.qty || 0), 0),
    warmItems: done
      .filter((r) => r.need && WARM_CATEGORIES.includes(r.need.category))
      .reduce((s, r) => s + (r.pledge.qty || 0), 0),
    organisationsHelped: orgIds.size,
    proofsReceived: rows.filter((r) => r.pledge.status === 'proof_uploaded').length,
    waitingForHandoff: rows.filter((r) => r.pledge.status === 'pledged').length,
  };
}

const BADGES = [
  { id: 'first-gift', name: 'First Gift', description: 'Your first donation was handed over and confirmed.', target: 1, measure: (s) => s.completedDonations },
  { id: 'warm-hands', name: 'Warm Hands', description: 'Gave 5 or more blankets or clothes.', target: 5, measure: (s) => s.warmItems },
  { id: 'full-circle', name: 'Full Circle', description: 'Received proof photo of a donation in use.', target: 1, measure: (s) => s.proofsReceived },
  { id: 'many-doors', name: 'Many Doors', description: 'Helped 2 different organisations.', target: 2, measure: (s) => s.organisationsHelped },
  { id: 'steady-giver', name: 'Steady Giver', description: 'Completed 5 donations.', target: 5, measure: (s) => s.completedDonations },
];

function computeBadges(stats) {
  return BADGES.map((b) => {
    const current = b.measure(stats);
    return {
      id: b.id,
      name: b.name,
      description: b.description,
      earned: current >= b.target,
      progress: { current: Math.min(current, b.target), target: b.target },
    };
  });
}

// Short, stable certificate number derived from the pledge id (same pledge -> same number).
function certificateNumber(pledgeId) {
  const hash = require('crypto').createHash('sha256').update(String(pledgeId)).digest('hex');
  return `GT-${hash.slice(0, 8).toUpperCase()}`;
}

module.exports = { COMPLETED, computeStats, computeBadges, certificateNumber, BADGES };
