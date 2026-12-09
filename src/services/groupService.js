const { pool, withTransaction } = require('../db/pool');
const AppError = require('../utils/AppError');

// Creates the group AND adds the creator as its first member, in one transaction.
async function createGroup(userId, name) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO groups (name, created_by) VALUES ($1, $2)
       RETURNING id, name, created_by, created_at`,
      [name.trim(), userId]
    );
    await client.query('INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)', [rows[0].id, userId]);
    return {
      id: rows[0].id,
      name: rows[0].name,
      createdBy: rows[0].created_by,
      createdAt: rows[0].created_at,
    };
  });
}

// Groups the user belongs to, with member count. JOIN + GROUP BY + ORDER BY.
async function listMyGroups(userId) {
  const { rows } = await pool.query(
    `SELECT g.id, g.name, g.created_at, COUNT(all_m.user_id)::int AS member_count
     FROM group_members me
     JOIN groups g             ON g.id = me.group_id
     JOIN group_members all_m  ON all_m.group_id = g.id
     WHERE me.user_id = $1
     GROUP BY g.id
     ORDER BY g.created_at DESC`,
    [userId]
  );
  return rows.map((r) => ({ id: r.id, name: r.name, memberCount: r.member_count, createdAt: r.created_at }));
}

// One group with its creator and all members. Two JOIN queries.
async function getGroupWithMembers(groupId) {
  const groupResult = await pool.query(
    `SELECT g.id, g.name, g.created_at, u.id AS creator_id, u.name AS creator_name
     FROM groups g
     JOIN users u ON u.id = g.created_by
     WHERE g.id = $1`,
    [groupId]
  );
  if (groupResult.rows.length === 0) throw new AppError(404, 'Group not found');

  const membersResult = await pool.query(
    `SELECT u.id, u.name, u.email, gm.joined_at
     FROM group_members gm
     JOIN users u ON u.id = gm.user_id
     WHERE gm.group_id = $1
     ORDER BY gm.joined_at ASC`,
    [groupId]
  );

  const g = groupResult.rows[0];
  return {
    id: g.id,
    name: g.name,
    createdAt: g.created_at,
    createdBy: { id: g.creator_id, name: g.creator_name },
    members: membersResult.rows.map((m) => ({ id: m.id, name: m.name, email: m.email, joinedAt: m.joined_at })),
  };
}

// Only the group creator can add members.
// Unknown userId -> FK violation (400). Already a member -> composite PK violation (409).
async function addMember(group, requesterId, userId) {
  if (group.createdBy !== requesterId) {
    throw new AppError(403, 'Only the group creator can add members');
  }
  await pool.query('INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)', [group.id, userId]);
  return getGroupWithMembers(group.id);
}

module.exports = { createGroup, listMyGroups, getGroupWithMembers, addMember };
