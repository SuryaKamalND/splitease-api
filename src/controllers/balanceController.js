const { getGroupBalances } = require('../services/balanceService');
const { createSettlement } = require('../services/settlementService');

// GET /api/groups/:groupId/balances -> 200
async function balances(req, res) {
  res.status(200).json(await getGroupBalances(req.group.id));
}

// POST /api/groups/:groupId/settlements -> 201
async function settle(req, res) {
  const settlement = await createSettlement(req.group.id, req.user.id, req.body);
  res.status(201).json(settlement);
}

module.exports = { balances, settle };
