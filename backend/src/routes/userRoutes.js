const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const checkRole = require('../middleware/checkRole');
const { createUser, resetPassword } = require('../controllers/userController');

// POST /api/users — admin_manager and hr ONLY
router.post('/', auth, checkRole(['admin_manager', 'hr']), createUser);

// POST /api/users/:employee_id/reset-password — admin_manager and hr ONLY
router.post('/:employee_id/reset-password', auth, checkRole(['admin_manager', 'hr']), resetPassword);

module.exports = router;
