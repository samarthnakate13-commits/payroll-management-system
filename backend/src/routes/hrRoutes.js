const express = require('express');
const router = express.Router();
const hrController = require('../controllers/hrController');
const auth = require('../middleware/auth');
const checkRole = require('../middleware/checkRole');

// GET /api/hr/summary — hr and admin_manager only
router.get('/summary', auth, checkRole(['hr', 'admin_manager']), hrController.getHrSummary);

// GET /api/hr/attendance-insight — hr and admin_manager only
router.get('/attendance-insight', auth, checkRole(['hr', 'admin_manager']), hrController.getAttendanceInsight);

// GET /api/hr/attendance-insight/ai — hr and admin_manager only
router.get('/attendance-insight/ai', auth, checkRole(['hr', 'admin_manager']), hrController.getAttendanceInsightAi);

module.exports = router;

