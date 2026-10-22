const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const checkRole = require('../middleware/checkRole');
const { getLeaves, createLeave, reviewLeave, getLeaveBalance } = require('../controllers/leaveController');

// GET /api/leave/balance — employee, leader, hr (self-scoped)
router.get('/balance', auth, checkRole(['employee', 'leader', 'hr']), getLeaveBalance);

// GET /api/leaves — all authenticated roles (scoped inside controller)
router.get('/', auth, getLeaves);

// POST /api/leaves — employee, leader, hr can submit their own leave (admin_manager excluded)
router.post('/', auth, checkRole(['employee', 'leader', 'hr']), createLeave);

// PATCH /api/leaves/:id — admin_manager + leader only (further team-scoped inside controller)
router.patch('/:id', auth, checkRole(['admin_manager', 'leader']), reviewLeave);

module.exports = router;
