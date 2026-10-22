const express = require('express');
const router = express.Router();
const salaryController = require('../controllers/salaryController');
const authenticateToken = require('../middleware/auth');
const checkRole = require('../middleware/checkRole');

// All salary routes require authentication
router.use(authenticateToken);

// GET /api/salary - latest structure per employee as of today (hr, admin_manager)
router.get('/', checkRole(['hr', 'admin_manager']), salaryController.getAllLatestSalary);

// POST /api/salary - create new structure row (hr, admin_manager)
router.post('/', checkRole(['hr', 'admin_manager']), salaryController.createSalaryStructure);

// GET /api/salary/:employee_id/history - all structure rows newest first (hr, admin_manager)
router.get('/:employee_id/history', checkRole(['hr', 'admin_manager']), salaryController.getSalaryHistory);

// GET /api/salary/:employee_id - return latest SalaryStructure row (role-scoped inside controller)
router.get('/:employee_id', salaryController.getLatestSalaryStructure);

module.exports = router;
