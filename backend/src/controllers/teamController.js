const db = require('../config/db');

/**
 * GET /api/teams
 * Public endpoint to fetch all teams (team_id, team_name only) ordered by team_name
 */
const getAllTeams = async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT team_id, team_name FROM Team ORDER BY team_name ASC'
    );
    return res.status(200).json({
      success: true,
      data: rows
    });
  } catch (error) {
    console.error('Error fetching teams:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch teams',
      error: error.message
    });
  }
};

/**
 * PATCH /api/teams/:id/project
 * admin_manager only.
 * Body: { project_id } (a number, or null to unassign).
 * 400 if the team or the project does not exist.
 * A project may be shared by several teams.
 */
const updateTeamProject = async (req, res) => {
  let connection;
  try {
    const teamId = parseInt(req.params.id, 10);
    if (isNaN(teamId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid team ID: must be an integer'
      });
    }

    const { project_id } = req.body;

    if (project_id === undefined) {
      return res.status(400).json({
        success: false,
        message: 'project_id is required (number or null)'
      });
    }

    let targetProjectId = null;
    if (project_id !== null) {
      if (typeof project_id !== 'number' && (typeof project_id !== 'string' || isNaN(parseInt(project_id, 10)))) {
        return res.status(400).json({
          success: false,
          message: 'project_id must be a number or null'
        });
      }
      targetProjectId = parseInt(project_id, 10);
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    // Check if team exists with FOR UPDATE
    const [teamRows] = await connection.query(
      `SELECT team_id, team_name, project_id, leader_id FROM Team WHERE team_id = ? FOR UPDATE`,
      [teamId]
    );

    if (teamRows.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Team with ID ${teamId} does not exist`
      });
    }

    const currentTeam = teamRows[0];

    if (targetProjectId !== null) {
      // Check if project exists
      const [projRows] = await connection.query(
        `SELECT project_id, project_name FROM Projects WHERE project_id = ?`,
        [targetProjectId]
      );

      if (projRows.length === 0) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Project with ID ${targetProjectId} does not exist`
        });
      }
    }

    if (currentTeam.project_id !== targetProjectId) {
      let auditEmployeeId = req.user.employee_id;
      if (currentTeam.leader_id !== null) {
        auditEmployeeId = currentTeam.leader_id;
      }

      let oldVal = 'null';
      if (currentTeam.project_id !== null) {
        oldVal = String(currentTeam.project_id);
      }

      let newVal = 'null';
      if (targetProjectId !== null) {
        newVal = String(targetProjectId);
      }

      await connection.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
         VALUES (?, ?, 'team_project', ?, ?, NOW())`,
        [auditEmployeeId, req.user.user_id, oldVal, newVal]
      );
    }

    // Update team project_id
    await connection.query(
      `UPDATE Team SET project_id = ? WHERE team_id = ?`,
      [targetProjectId, teamId]
    );

    await connection.commit();

    let msg = 'Project unassigned from team successfully';
    if (targetProjectId !== null) {
      msg = 'Project assigned to team successfully';
    }

    return res.status(200).json({
      success: true,
      message: msg,
      data: {
        team_id: teamId,
        project_id: targetProjectId
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error updating team project:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update team project',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

module.exports = {
  getAllTeams,
  updateTeamProject
};
