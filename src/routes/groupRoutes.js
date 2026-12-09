const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const requireMember = require('../middleware/requireMember');
const validateBody = require('../middleware/validateBody');
const groups = require('../controllers/groupController');
const expenses = require('../controllers/expenseController');
const balances = require('../controllers/balanceController');

// Mounted at /api/groups with identifyUser already applied (see app.js).
// Nested resources: a group HAS members, expenses, balances and settlements.
const router = express.Router();

router.post(
  '/',
  validateBody([{ field: 'name', type: 'string', required: true, minLength: 2, maxLength: 80 }]),
  asyncHandler(groups.create)
);
router.get('/', asyncHandler(groups.listMine));

router.get('/:groupId', requireMember, asyncHandler(groups.getOne));

router.post(
  '/:groupId/members',
  requireMember,
  validateBody([{ field: 'userId', type: 'integer', required: true, min: 1 }]),
  asyncHandler(groups.addMember)
);

router.post(
  '/:groupId/expenses',
  requireMember,
  validateBody([
    { field: 'description', type: 'string', required: true, minLength: 2, maxLength: 120 },
    { field: 'amountPaise', type: 'integer', required: true, min: 1, max: 100000000 },
    { field: 'splitBetween', type: 'intArray', required: true },
    { field: 'spentOn', type: 'date', required: false },
  ]),
  asyncHandler(expenses.create)
);
router.get('/:groupId/expenses', requireMember, asyncHandler(expenses.list));
router.delete('/:groupId/expenses/:expenseId', requireMember, asyncHandler(expenses.remove));

router.get('/:groupId/balances', requireMember, asyncHandler(balances.balances));
router.post(
  '/:groupId/settlements',
  requireMember,
  validateBody([
    { field: 'toUserId', type: 'integer', required: true, min: 1 },
    { field: 'amountPaise', type: 'integer', required: true, min: 1, max: 100000000 },
  ]),
  asyncHandler(balances.settle)
);

module.exports = router;
