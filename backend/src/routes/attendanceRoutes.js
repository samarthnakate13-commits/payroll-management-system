const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const checkRole = require('../middleware/checkRole');
const {
  getAttendance,
  loginAttendance,
  checkoutAttendance,
  getTodayAttendance,
  getRosterAttendance,
  markAttendance,
  createCorrectionRequest,
  getMyCorrectionRequests,
  getCorrectionRequests,
  reviewCorrectionRequest
} = require('../controllers/attendanceController');

// GET /api/attendance/today — employee, leader, hr
router.get('/today', auth, checkRole(['employee', 'leader', 'hr']), getTodayAttendance);

// GET /api/attendance/roster — leader only
router.get('/roster', auth, checkRole(['leader']), getRosterAttendance);

// PATCH /api/attendance/mark — leader only
router.patch('/mark', auth, checkRole(['leader']), markAttendance);

// POST /api/attendance/login — employee, leader, hr
router.post('/login', auth, checkRole(['employee', 'leader', 'hr']), loginAttendance);

// PATCH /api/attendance/checkout — employee, leader, hr
router.patch('/checkout', auth, checkRole(['employee', 'leader', 'hr']), checkoutAttendance);

// Employee/Leader/HR correction requests
router.post('/corrections', auth, checkRole(['employee', 'leader', 'hr']), createCorrectionRequest);
router.get('/corrections/mine', auth, checkRole(['employee', 'leader', 'hr']), getMyCorrectionRequests);

// HR/Admin correction requests
router.get('/corrections', auth, checkRole(['hr', 'admin_manager']), getCorrectionRequests);
router.patch('/corrections/:id', auth, checkRole(['hr', 'admin_manager']), reviewCorrectionRequest);

// GET /api/attendance — all authenticated roles (scoped inside controller)
router.get('/', auth, getAttendance);

module.exports = router;



