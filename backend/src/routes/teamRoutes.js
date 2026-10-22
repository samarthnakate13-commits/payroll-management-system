const express = require('express');
const router = express.Router();
const teamController = require('../controllers/teamController');
const auth = require('../middleware/auth');
const checkRole = require('../middleware/checkRole');

// GET /api/teams - Public route (no auth middleware)
router.get('/', teamController.getAllTeams);

// PATCH /api/teams/:id/project — admin_manager only
router.patch('/:id/project', auth, checkRole(['admin_manager']), teamController.updateTeamProject);

module.exports = router;
