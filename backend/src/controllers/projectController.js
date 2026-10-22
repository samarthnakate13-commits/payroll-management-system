const db = require('../config/db');

/**
 * GET /api/projects/team-summary
 * Role-scoped project team summary:
 * - leader: gets their own team's summary (403 if team_id query param doesn't match leader's team)
 * - admin_manager, hr: requires ?team_id query parameter
 * - employee: 403 forbidden
 *
 * Returns: {
 *   project_id,
 *   project_name,
 *   assigned_budget,
 *   used (sum of gross_pay on payroll with status processed or paid for team's employees, <= current month),
 *   latest_month: { month, year, net_pay_total, gross_total },
 *   monthly: last 6 months with records, each { month, year, gross_total, net_total }
 * }
 * If the team has no project, returns project_id null and zeros.
 */
const getTeamSummary = async (req, res) => {
  try {
    const { employee_id, role } = req.user;
    let targetTeamId;

    if (role === 'leader') {
      const [leaderRows] = await db.query(
        `SELECT team_id FROM Employee WHERE employee_id = ?`,
        [employee_id]
      );
      const leaderTeamId = leaderRows.length > 0 ? leaderRows[0].team_id : null;

      if (!leaderTeamId) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Leader has no assigned team'
        });
      }

      if (req.query.team_id !== undefined && req.query.team_id !== '') {
        const queryTeamId = parseInt(req.query.team_id, 10);
        if (queryTeamId !== leaderTeamId) {
          return res.status(403).json({
            success: false,
            message: 'Forbidden: Leaders can only view summary for their own team'
          });
        }
      }

      targetTeamId = leaderTeamId;
    } else if (role === 'admin_manager' || role === 'hr') {
      if (!req.query.team_id || req.query.team_id === '') {
        return res.status(400).json({
          success: false,
          message: 'team_id query parameter is required'
        });
      }

      targetTeamId = parseInt(req.query.team_id, 10);
      if (isNaN(targetTeamId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid team_id parameter: must be an integer'
        });
      }
    } else {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Role '${role}' is not authorized to view team project summary`
      });
    }

    // Look up team and its project
    const [teamRows] = await db.query(
      `SELECT t.team_id, t.team_name, t.project_id, p.project_name, p.assigned_budget
       FROM Team t
       LEFT JOIN Projects p ON t.project_id = p.project_id
       WHERE t.team_id = ?`,
      [targetTeamId]
    );

    if (teamRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Team with ID ${targetTeamId} not found`
      });
    }

    const team = teamRows[0];

    // If team has no project, return project_id null and zeros
    if (team.project_id === null) {
      return res.status(200).json({
        success: true,
        data: {
          project_id: null,
          project_name: null,
          assigned_budget: 0,
          used: 0,
          latest_month: {
            month: null,
            year: null,
            net_pay_total: 0,
            gross_total: 0
          },
          monthly: []
        }
      });
    }

    // Calculate 'used': sum of gross_pay for processed or paid payroll records for team's employees
    // Must ignore any payroll later than current month
    const [usedRows] = await db.query(
      `SELECT COALESCE(SUM(pr.gross_pay), 0) AS used
       FROM Payroll pr
       JOIN Employee e ON pr.employee_id = e.employee_id
       WHERE e.team_id = ?
         AND pr.status IN ('processed', 'paid')
         AND (pr.year < YEAR(CURDATE()) OR (pr.year = YEAR(CURDATE()) AND pr.month <= MONTH(CURDATE())))`,
      [targetTeamId]
    );
    const used = Number(usedRows[0].used);

    // Monthly breakdown: last 6 months with records, each {month, year, gross_total, net_total}
    // Must ignore any payroll later than current month
    const [monthlyRows] = await db.query(
      `SELECT 
         pr.month,
         pr.year,
         COALESCE(SUM(pr.gross_pay), 0) AS gross_total,
         COALESCE(SUM(pr.net_pay), 0) AS net_total
       FROM Payroll pr
       JOIN Employee e ON pr.employee_id = e.employee_id
       WHERE e.team_id = ?
         AND pr.status IN ('processed', 'paid')
         AND (pr.year < YEAR(CURDATE()) OR (pr.year = YEAR(CURDATE()) AND pr.month <= MONTH(CURDATE())))
       GROUP BY pr.year, pr.month
       ORDER BY pr.year DESC, pr.month DESC
       LIMIT 6`,
      [targetTeamId]
    );

    const monthly = monthlyRows.map(m => ({
      month: m.month,
      year: m.year,
      gross_total: Number(m.gross_total),
      net_total: Number(m.net_total)
    }));

    const latest_month = monthly.length > 0 ? {
      month: monthly[0].month,
      year: monthly[0].year,
      net_pay_total: monthly[0].net_total,
      gross_total: monthly[0].gross_total
    } : {
      month: null,
      year: null,
      net_pay_total: 0,
      gross_total: 0
    };

    return res.status(200).json({
      success: true,
      data: {
        project_id: team.project_id,
        project_name: team.project_name,
        assigned_budget: team.assigned_budget !== null ? Number(team.assigned_budget) : 0,
        used,
        latest_month,
        monthly
      }
    });
  } catch (error) {
    console.error('Error fetching project team summary:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch project team summary',
      error: error.message
    });
  }
};

/**
 * GET /api/projects
 * admin_manager and hr only.
 * Returns list of { project_id, project_name, assigned_budget }.
 */
const getAllProjects = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT project_id, project_name, assigned_budget
       FROM Projects
       ORDER BY project_id ASC`
    );

    const formattedRows = rows.map(r => ({
      project_id: r.project_id,
      project_name: r.project_name,
      assigned_budget: r.assigned_budget !== null ? Number(r.assigned_budget) : null
    }));

    return res.status(200).json({
      success: true,
      count: formattedRows.length,
      data: formattedRows
    });
  } catch (error) {
    console.error('Error fetching projects:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch projects',
      error: error.message
    });
  }
};

/**
 * POST /api/projects
 * admin_manager only.
 * Body: { project_name, assigned_budget }
 * Validates budget >= 0.
 */
const createProject = async (req, res) => {
  let connection;
  try {
    const { project_name, assigned_budget } = req.body;

    if (!project_name || typeof project_name !== 'string' || project_name.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'project_name is required'
      });
    }

    if (assigned_budget === undefined || assigned_budget === null || isNaN(Number(assigned_budget)) || Number(assigned_budget) < 0) {
      return res.status(400).json({
        success: false,
        message: 'assigned_budget must be a valid number >= 0'
      });
    }

    const cleanName = project_name.trim();
    const cleanBudget = Number(assigned_budget);

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [result] = await connection.query(
      `INSERT INTO Projects (project_name, assigned_budget) VALUES (?, ?)`,
      [cleanName, cleanBudget]
    );

    const newProjectId = result.insertId;

    let auditEmployeeId = req.user.employee_id;
    let auditNewVal = cleanName;
    if (auditNewVal.length > 255) {
      auditNewVal = auditNewVal.substring(0, 255);
    }

    await connection.query(
      `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
       VALUES (?, ?, 'project_created', NULL, ?, NOW())`,
      [auditEmployeeId, req.user.user_id, auditNewVal]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'Project created successfully',
      data: {
        project_id: newProjectId,
        project_name: cleanName,
        assigned_budget: cleanBudget
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error creating project:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create project',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * PATCH /api/projects/:id
 * admin_manager only.
 * Body: { project_name, assigned_budget }
 * Validates budget >= 0 if provided.
 */
const updateProject = async (req, res) => {
  let connection;
  try {
    const projectId = parseInt(req.params.id, 10);
    if (isNaN(projectId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid project ID: must be an integer'
      });
    }

    const { project_name, assigned_budget } = req.body;

    if (project_name === undefined && assigned_budget === undefined) {
      return res.status(400).json({
        success: false,
        message: 'At least one field (project_name or assigned_budget) is required to update'
      });
    }

    if (assigned_budget !== undefined) {
      if (assigned_budget === null || isNaN(Number(assigned_budget)) || Number(assigned_budget) < 0) {
        return res.status(400).json({
          success: false,
          message: 'assigned_budget must be a valid number >= 0'
        });
      }
    }

    if (project_name !== undefined) {
      if (typeof project_name !== 'string' || project_name.trim().length === 0) {
        return res.status(400).json({
          success: false,
          message: 'project_name cannot be empty'
        });
      }
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    // Check project existence with FOR UPDATE
    const [existing] = await connection.query(
      `SELECT project_id, project_name, assigned_budget FROM Projects WHERE project_id = ? FOR UPDATE`,
      [projectId]
    );

    if (existing.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `Project with ID ${projectId} not found`
      });
    }

    let cleanName = existing[0].project_name;
    if (project_name !== undefined) {
      cleanName = project_name.trim();
    }

    let cleanBudget = existing[0].assigned_budget;
    if (assigned_budget !== undefined) {
      cleanBudget = Number(assigned_budget);
    }

    if (cleanName !== existing[0].project_name) {
      let oldNameVal = existing[0].project_name;
      if (oldNameVal.length > 255) {
        oldNameVal = oldNameVal.substring(0, 255);
      }
      let newNameVal = cleanName;
      if (newNameVal.length > 255) {
        newNameVal = newNameVal.substring(0, 255);
      }
      await connection.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
         VALUES (?, ?, 'project_name', ?, ?, NOW())`,
        [req.user.employee_id, req.user.user_id, oldNameVal, newNameVal]
      );
    }

    if (Number(cleanBudget) !== Number(existing[0].assigned_budget)) {
      let oldBudgetVal = String(existing[0].assigned_budget);
      if (oldBudgetVal.length > 255) {
        oldBudgetVal = oldBudgetVal.substring(0, 255);
      }
      let newBudgetVal = String(cleanBudget);
      if (newBudgetVal.length > 255) {
        newBudgetVal = newBudgetVal.substring(0, 255);
      }
      await connection.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
         VALUES (?, ?, 'assigned_budget', ?, ?, NOW())`,
        [req.user.employee_id, req.user.user_id, oldBudgetVal, newBudgetVal]
      );
    }

    await connection.query(
      `UPDATE Projects SET project_name = ?, assigned_budget = ? WHERE project_id = ?`,
      [cleanName, cleanBudget, projectId]
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: 'Project updated successfully',
      data: {
        project_id: projectId,
        project_name: cleanName,
        assigned_budget: Number(cleanBudget)
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error updating project:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update project',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

module.exports = {
  getTeamSummary,
  getAllProjects,
  createProject,
  updateProject
};
