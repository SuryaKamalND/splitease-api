const expenseService = require('../services/expenseService');
const AppError = require('../utils/AppError');

// POST /api/groups/:groupId/expenses -> 201 Created
async function create(req, res) {
  const expense = await expenseService.createExpense(req.group.id, req.user.id, req.body);
  res.status(201).json(expense);
}

// GET /api/groups/:groupId/expenses?paidBy=&from=&to=&sort= -> 200
async function list(req, res) {
  const filters = parseFilters(req.query);
  res.status(200).json(await expenseService.listExpenses(req.group.id, filters));
}

// DELETE /api/groups/:groupId/expenses/:expenseId -> 204 No Content
async function remove(req, res) {
  const expenseId = Number(req.params.expenseId);
  if (!Number.isInteger(expenseId) || expenseId <= 0) throw new AppError(400, 'Invalid expense id');
  await expenseService.deleteExpense(req.group, req.user.id, expenseId);
  res.status(204).end();
}

// Query strings are always strings: convert and check them here (400 on bad input).
function parseFilters(query) {
  const problems = [];
  const filters = {};

  if (query.paidBy !== undefined) {
    const paidBy = Number(query.paidBy);
    if (!Number.isInteger(paidBy) || paidBy <= 0) problems.push('paidBy must be a user id');
    else filters.paidBy = paidBy;
  }
  for (const key of ['from', 'to']) {
    if (query[key] !== undefined) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(query[key]) || Number.isNaN(Date.parse(query[key]))) {
        problems.push(`${key} must be a date like 2026-12-01`);
      } else {
        filters[key] = query[key];
      }
    }
  }
  if (query.sort !== undefined) filters.sort = query.sort;

  if (problems.length) throw new AppError(400, 'Invalid query parameters', problems);
  return filters;
}

module.exports = { create, list, remove };
