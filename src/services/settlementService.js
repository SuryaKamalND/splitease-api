const { pool } = require('../db/pool');
const AppError = require('../utils/AppError');

// "I paid <toUserId> back <amountPaise>". The payer is always the logged-in user.
async function createSettlement(groupId, fromUserId, { toUserId, amountPaise }) {
  if (toUserId === fromUserId) {
    throw new AppError(400, 'You cannot settle with yourself');
  }

  const { rows: member } = await pool.query(
    'SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2',
    [groupId, toUserId]
  );
  if (member.length === 0) {
    throw new AppError(400, 'The person you paid must be a member of this group');
  }

  const { rows } = await pool.query(
    `INSERT INTO settlements (group_id, from_user_id, to_user_id, amount_paise)
     VALUES ($1, $2, $3, $4)
     RETURNING id, group_id, from_user_id, to_user_id, amount_paise, created_at`,
    [groupId, fromUserId, toUserId, amountPaise]
  );

  const s = rows[0];
  return {
    id: s.id,
    groupId: s.group_id,
    fromUserId: s.from_user_id,
    toUserId: s.to_user_id,
    amountPaise: s.amount_paise,
    createdAt: s.created_at,
  };
}

module.exports = { createSettlement };
