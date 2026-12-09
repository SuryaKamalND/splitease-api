const { pool, withTransaction } = require('../db/pool');
const AppError = require('../utils/AppError');
const { calculateEqualSplits } = require('../utils/splitCalculator');

/**
 * Adds an expense paid by `paidBy`, split equally between `splitBetween`.
 * The expense row and all split rows are saved in ONE transaction:
 * if any insert fails, nothing is saved (no half-saved expense).
 */
async function createExpense(groupId, paidBy, { description, amountPaise, splitBetween, spentOn }) {
  // Every person in the split must be a member of this group.
  const { rows: memberRows } = await pool.query(
    'SELECT user_id FROM group_members WHERE group_id = $1 AND user_id = ANY($2::int[])',
    [groupId, splitBetween]
  );
  if (memberRows.length !== splitBetween.length) {
    const found = new Set(memberRows.map((r) => r.user_id));
    const notMembers = splitBetween.filter((id) => !found.has(id));
    throw new AppError(400, 'Everyone in splitBetween must be a member of the group', { notMembers });
  }

  const splits = calculateEqualSplits(amountPaise, splitBetween);

  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO expenses (group_id, paid_by, description, amount_paise, spent_on)
       VALUES ($1, $2, $3, $4, COALESCE($5::date, CURRENT_DATE))
       RETURNING id, group_id, paid_by, description, amount_paise, spent_on, created_at`,
      [groupId, paidBy, description.trim(), amountPaise, spentOn || null]
    );
    const expense = rows[0];

    for (const split of splits) {
      await client.query(
        'INSERT INTO expense_splits (expense_id, user_id, share_paise) VALUES ($1, $2, $3)',
        [expense.id, split.userId, split.sharePaise]
      );
    }

    return {
      id: expense.id,
      groupId: expense.group_id,
      paidBy: expense.paid_by,
      description: expense.description,
      amountPaise: expense.amount_paise,
      spentOn: expense.spent_on,
      createdAt: expense.created_at,
      splits,
    };
  });
}

// Fixed whitelist: user input picks a key, never raw SQL.
const SORT_OPTIONS = {
  date_desc: 'e.spent_on DESC, e.id DESC',
  date_asc: 'e.spent_on ASC, e.id ASC',
  amount_desc: 'e.amount_paise DESC, e.id DESC',
  amount_asc: 'e.amount_paise ASC, e.id ASC',
};

/**
 * Lists a group's expenses with the payer's name (JOIN) and how many people share each one.
 * Optional filters: paidBy, from, to. Optional sort (whitelisted).
 */
async function listExpenses(groupId, { paidBy = null, from = null, to = null, sort = 'date_desc' } = {}) {
  const orderBy = SORT_OPTIONS[sort];
  if (!orderBy) {
    throw new AppError(400, `sort must be one of: ${Object.keys(SORT_OPTIONS).join(', ')}`);
  }

  const { rows } = await pool.query(
    `SELECT e.id, e.description, e.amount_paise, e.spent_on, e.created_at,
            u.id AS paid_by_id, u.name AS paid_by_name,
            COUNT(es.user_id)::int AS shared_by
     FROM expenses e
     JOIN users u           ON u.id = e.paid_by
     JOIN expense_splits es ON es.expense_id = e.id
     WHERE e.group_id = $1
       AND ($2::int  IS NULL OR e.paid_by  = $2)
       AND ($3::date IS NULL OR e.spent_on >= $3)
       AND ($4::date IS NULL OR e.spent_on <= $4)
     GROUP BY e.id, u.id
     ORDER BY ${orderBy}`,
    [groupId, paidBy, from, to]
  );

  return rows.map((r) => ({
    id: r.id,
    description: r.description,
    amountPaise: r.amount_paise,
    spentOn: r.spent_on,
    createdAt: r.created_at,
    paidBy: { id: r.paid_by_id, name: r.paid_by_name },
    sharedBy: r.shared_by,
  }));
}

// Only the payer or the group creator may delete. Splits are removed by ON DELETE CASCADE.
async function deleteExpense(group, requesterId, expenseId) {
  const { rows } = await pool.query(
    'SELECT id, paid_by FROM expenses WHERE id = $1 AND group_id = $2',
    [expenseId, group.id]
  );
  if (rows.length === 0) throw new AppError(404, 'Expense not found in this group');

  const isPayer = rows[0].paid_by === requesterId;
  const isCreator = group.createdBy === requesterId;
  if (!isPayer && !isCreator) {
    throw new AppError(403, 'Only the person who paid or the group creator can delete this expense');
  }

  await pool.query('DELETE FROM expenses WHERE id = $1', [expenseId]);
}

module.exports = { createExpense, listExpenses, deleteExpense, SORT_OPTIONS };
