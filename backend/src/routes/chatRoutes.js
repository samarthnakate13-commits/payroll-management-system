const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const checkRole = require('../middleware/checkRole');
const { getChats, handleChat, resolveChat, escalateChat } = require('../controllers/chatController');

// GET /api/chat — admin_manager, hr, employee (leader blocked)
router.get('/', auth, checkRole(['admin_manager', 'hr', 'employee']), getChats);

// POST /api/chat — employee ONLY
router.post('/', auth, checkRole(['employee']), handleChat);

// PATCH /api/chat/:id/escalate — employee ONLY (also accept POST for compatibility)
router.patch('/:id/escalate', auth, checkRole(['employee']), escalateChat);
router.post('/:id/escalate', auth, checkRole(['employee']), escalateChat);

// PATCH /api/chat/:id — hr and admin_manager ONLY
router.patch('/:id', auth, checkRole(['hr', 'admin_manager']), resolveChat);

module.exports = router;
