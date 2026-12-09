const { pool } = require('../db/pool');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// Allows the request only if req.user is a member of :groupId.
// 404 if the group doesn't exist, 403 if the user is not in it.
const requireMember = asyncHandler(async (req, res, next) => {
  const groupId = Number(req.params.groupId);
  if (!Number.isInteger(groupId) || groupId <= 0) {
    throw new AppError(400, 'Invalid group id');
  }

  const { rows } = await pool.query(
    `SELECT g.id, g.name, g.created_by,
            EXISTS (SELECT 1 FROM group_members gm
                    WHERE gm.group_id = g.id AND gm.user_id = $2) AS is_member
     FROM groups g
     WHERE g.id = $1`,
    [groupId, req.user.id]
  );

  if (rows.length === 0) throw new AppError(404, 'Group not found');
  if (!rows[0].is_member) throw new AppError(403, 'You are not a member of this group');

  req.group = { id: rows[0].id, name: rows[0].name, createdBy: rows[0].created_by };
  next();
});

module.exports = requireMember;
