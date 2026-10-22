const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const checkRole = require('../middleware/checkRole');

const adminController = require('../controllers/adminController');
const organizationController = require('../controllers/organizationController');
const peopleController = require('../controllers/peopleController');
const auditController = require('../controllers/auditController');
const analyticsController = require('../controllers/analyticsController');

// All admin routes require authentication and admin_manager role
router.use(auth);
router.use(checkRole(['admin_manager']));

// Analytics (Batch 1 / Stage 8)
router.get('/analytics', analyticsController.getAnalytics);

// Dashboard / Approvals
router.get('/summary', adminController.getAdminSummary);
router.get('/approvals', adminController.getAdminApprovals);
router.get('/attendance-approvals', adminController.getAdminAttendanceApprovals);
router.patch('/attendance-approvals/:attendance_id', adminController.reviewAdminAttendanceApproval);

// Organization (Stage 5)
router.post('/departments', organizationController.createDepartment);
router.patch('/departments/:id', organizationController.updateDepartment);
router.post('/teams', organizationController.createTeam);
router.patch('/teams/:id/leader', organizationController.updateTeamLeader);
router.get('/organization', organizationController.getOrganization);

// People (Stage 6)
router.get('/people', peopleController.getPeople);
router.post('/people', peopleController.createPerson);
router.patch('/people/:employee_id/role', peopleController.updatePersonRole);
router.patch('/people/:employee_id/status', peopleController.updatePersonStatus);
router.patch('/people/:employee_id/move', peopleController.movePerson);
router.post('/people/:employee_id/reset-password', peopleController.resetPersonPassword);

// Audit Log (Stage 7)
router.get('/audit/export', auditController.exportAuditLog);
router.get('/audit', auditController.getAuditLog);

module.exports = router;
