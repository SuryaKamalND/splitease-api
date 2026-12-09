const { pool } = require('../db/pool');

/**
 * Net balance of every member in a group, calculated in ONE SQL query.
 *
 *   net = paid - owed + settlements sent - settlements received
 *   negative  -> this person owes money
 *   positive  -> this person should get money back
 *   the sum of all nets in a group is always 0
 *
 * Why LEFT JOIN: a member who never paid or owed anything must still appear (with 0).
 *                An inner JOIN would drop them.
 * Why ::int:     SUM() of INT returns bigint, which the pg driver returns as a string.
 */
async function getGroupBalances(groupId, client = pool) {
  const { rows } = await client.query(
    `SELECT u.id AS user_id, u.name,
            COALESCE(p.paid, 0)     AS paid_paise,
            COALESCE(o.owed, 0)     AS owed_paise,
            COALESCE(s.sent, 0)     AS settled_sent_paise,
            COALESCE(r.received, 0) AS settled_received_paise,
            COALESCE(p.paid, 0) - COALESCE(o.owed, 0)
              + COALESCE(s.sent, 0) - COALESCE(r.received, 0) AS net_paise
     FROM group_members gm
     JOIN users u ON u.id = gm.user_id
     LEFT JOIN (SELECT paid_by AS user_id, SUM(amount_paise)::int AS paid
                FROM expenses
                WHERE group_id = $1
                GROUP BY paid_by) p ON p.user_id = u.id
     LEFT JOIN (SELECT es.user_id, SUM(es.share_paise)::int AS owed
                FROM expense_splits es
                JOIN expenses e ON e.id = es.expense_id
                WHERE e.group_id = $1
                GROUP BY es.user_id) o ON o.user_id = u.id
     LEFT JOIN (SELECT from_user_id AS user_id, SUM(amount_paise)::int AS sent
                FROM settlements
                WHERE group_id = $1
                GROUP BY from_user_id) s ON s.user_id = u.id
     LEFT JOIN (SELECT to_user_id AS user_id, SUM(amount_paise)::int AS received
                FROM settlements
                WHERE group_id = $1
                GROUP BY to_user_id) r ON r.user_id = u.id
     WHERE gm.group_id = $1
     ORDER BY net_paise ASC, u.name ASC`,
    [groupId]
  );

  return rows.map((r) => ({
    userId: r.user_id,
    name: r.name,
    paidPaise: r.paid_paise,
    owedPaise: r.owed_paise,
    settledSentPaise: r.settled_sent_paise,
    settledReceivedPaise: r.settled_received_paise,
    netPaise: r.net_paise,
  }));
}

module.exports = { getGroupBalances };
