const express = require('express');
const router = express.Router();
const employeeController = require('../controllers/employeeController');
const authenticateToken = require('../middleware/auth');
const checkRole = require('../middleware/checkRole');

// All employee routes require authentication
router.use(authenticateToken);

// GET /api/employees - role-scoped employee list
router.get('/', employeeController.getAllEmployees);

// GET /api/employees/me - self-scoped current employee profile (registered BEFORE /:id)
router.get('/me', employeeController.getMe);

// GET /api/employees/:id/audit - audit history (hr, admin_manager only)
router.get('/:id/audit', checkRole(['hr', 'admin_manager']), employeeController.getEmployeeAudit);

// GET /api/employees/:id - role-scoped single employee lookup
router.get('/:id', employeeController.getEmployeeById);

// PATCH /api/employees/:id - update employee details (hr, admin_manager only)
router.patch('/:id', checkRole(['hr', 'admin_manager']), employeeController.updateEmployee);

module.exports = router;
