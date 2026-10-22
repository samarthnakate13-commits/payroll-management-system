const express = require('express');
const router = express.Router();
const projectController = require('../controllers/projectController');
const auth = require('../middleware/auth');
const checkRole = require('../middleware/checkRole');

// GET /api/projects/team-summary — leader (own team), admin_manager & hr (with ?team_id)
router.get('/team-summary', auth, checkRole(['leader', 'admin_manager', 'hr']), projectController.getTeamSummary);

// GET /api/projects — admin_manager and hr
router.get('/', auth, checkRole(['admin_manager', 'hr']), projectController.getAllProjects);

// POST /api/projects — admin_manager only
router.post('/', auth, checkRole(['admin_manager']), projectController.createProject);

// PATCH /api/projects/:id — admin_manager only
router.patch('/:id', auth, checkRole(['admin_manager']), projectController.updateProject);

module.exports = router;
