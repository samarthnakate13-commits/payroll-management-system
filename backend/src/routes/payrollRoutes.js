const express = require('express');
const router = express.Router();
const payrollController = require('../controllers/payrollController');
const authenticateToken = require('../middleware/auth');
const checkRole = require('../middleware/checkRole');

// All payroll routes require authentication
router.use(authenticateToken);

// Pre-flight check (admin only) - must precede /:id
router.get('/preflight', checkRole(['admin_manager']), payrollController.getPreflight);

// Payroll overview (admin only) - must precede /:id
router.get('/overview', checkRole(['admin_manager']), payrollController.getPayrollOverview);

// Bulk mark as paid (admin only) - must precede /:id
router.post('/mark-paid', checkRole(['admin_manager']), payrollController.markPayrollPaidBulk);

// Single mark as paid (admin only)
router.patch('/:id/mark-paid', checkRole(['admin_manager']), payrollController.markPayrollPaidById);

// Recalculate single payroll (admin only)
router.post('/:id/recalculate', checkRole(['admin_manager']), payrollController.recalculatePayroll);

// GET /api/payroll - role-scoped list with optional filters
router.get('/', payrollController.getPayrollRecords);

// POST /api/payroll/run - admin_manager only
router.post('/run', checkRole(['admin_manager']), payrollController.runPayroll);

// GET /api/payroll/:id - role-scoped single payslip lookup (registered AFTER named endpoints)
router.get('/:id', payrollController.getPayrollById);

module.exports = router;
