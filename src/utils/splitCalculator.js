/**
 * Splits an amount (in paise) equally between users.
 * Any leftover paise go to the first members, so the shares ALWAYS add up
 * exactly to the original amount.
 *
 * Example: 10000 paise (₹100) between 3 users -> 3334, 3333, 3333
 */
function calculateEqualSplits(amountPaise, userIds) {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new Error('amountPaise must be a positive integer');
  }
  if (!Array.isArray(userIds) || userIds.length === 0) {
    throw new Error('userIds must be a non-empty array');
  }

  const base = Math.floor(amountPaise / userIds.length);
  const remainder = amountPaise % userIds.length;

  return userIds.map((userId, i) => ({
    userId,
    sharePaise: base + (i < remainder ? 1 : 0),
  }));
}

module.exports = { calculateEqualSplits };
