const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const identifyUser = require('../middleware/identifyUser');
const validateBody = require('../middleware/validateBody');
const users = require('../controllers/userController');

const router = express.Router();

// Registration is the only route that doesn't need X-User-Id.
router.post(
  '/',
  validateBody([
    { field: 'name', type: 'string', required: true, minLength: 2, maxLength: 80 },
    { field: 'email', type: 'email', required: true, maxLength: 120 },
  ]),
  asyncHandler(users.register)
);

router.get('/me', identifyUser, asyncHandler(users.me));
router.get('/me/reminders', identifyUser, asyncHandler(users.myReminders));

module.exports = router;
