const express = require('express');
const router = express.Router();
const anomalyController = require('../controllers/anomalyController');
const authenticateToken = require('../middleware/auth');
const checkRole = require('../middleware/checkRole');

// All anomaly routes require authentication
router.use(authenticateToken);

// GET /api/anomalies - role-scoped (admin_manager, hr, leader)
router.get('/', anomalyController.getAnomalies);

// PATCH /api/anomalies/:id - admin_manager only
router.patch('/:id', checkRole(['admin_manager']), anomalyController.reviewAnomaly);

module.exports = router;
