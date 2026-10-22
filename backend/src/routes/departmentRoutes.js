const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const checkRole = require('../middleware/checkRole');
const { getDepartments } = require('../controllers/departmentController');

// GET /api/departments — hr, admin_manager only
router.get('/', auth, checkRole(['hr', 'admin_manager']), getDepartments);

module.exports = router;
