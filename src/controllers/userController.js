const userService = require('../services/userService');

// POST /api/users -> 201 Created
async function register(req, res) {
  const user = await userService.createUser(req.body);
  res.status(201).json(user);
}

// GET /api/users/me -> 200
async function me(req, res) {
  res.status(200).json(req.user);
}

// GET /api/users/me/reminders -> 200
async function myReminders(req, res) {
  const reminders = await userService.getMyReminders(req.user.id);
  res.status(200).json(reminders);
}

module.exports = { register, me, myReminders };
