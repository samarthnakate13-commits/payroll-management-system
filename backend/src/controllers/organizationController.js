const db = require('../config/db');

/**
 * Truncate helper ensuring string within maxLength
 */
function truncateString(val, maxLength) {
  if (val === null || val === undefined) {
    return null;
  }
  const str = String(val).trim();
  if (str.length > maxLength) {
    return str.substring(0, maxLength);
  }
  return str;
}

/**
 * POST /api/admin/departments
 * Admin only.
 * Body: { department_name, department_head_id? }
 */
const createDepartment = async (req, res) => {
  let connection;
  try {
    const { department_name, department_head_id } = req.body || {};

    if (!department_name || typeof department_name !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'department_name is required'
      });
    }

    const cleanName = department_name.trim();
    if (cleanName.length < 1 || cleanName.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'department_name must be between 1 and 100 characters'
      });
    }

    // Check unique case-insensitive
    const [existing] = await db.query(
      `SELECT department_id FROM Department WHERE LOWER(department_name) = LOWER(?)`,
      [cleanName]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Department name already exists'
      });
    }

    let validHeadId = null;
    let headEmployee = null;

    if (department_head_id !== undefined && department_head_id !== null && department_head_id !== '') {
      const parsedHeadId = parseInt(department_head_id, 10);
      if (isNaN(parsedHeadId)) {
        return res.status(400).json({
          success: false,
          message: 'department_head_id must be a valid integer'
        });
      }

      const [empRows] = await db.query(
        `SELECT e.employee_id, e.full_name, e.employment_status, u.role
         FROM Employee e
         LEFT JOIN User u ON u.employee_id = e.employee_id
         WHERE e.employee_id = ?`,
        [parsedHeadId]
      );

      if (empRows.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Department head employee not found'
        });
      }

      headEmployee = empRows[0];

      if (headEmployee.employment_status !== 'active') {
        return res.status(400).json({
          success: false,
          message: 'Department head must be an active employee'
        });
      }

      if (headEmployee.role === 'admin_manager') {
        return res.status(400).json({
          success: false,
          message: 'Admin cannot be assigned as department head'
        });
      }

      validHeadId = parsedHeadId;
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [deptResult] = await connection.query(
      `INSERT INTO Department (department_name, department_head_id) VALUES (?, ?)`,
      [cleanName, validHeadId]
    );

    const newDeptId = deptResult.insertId;

    let auditEmployeeId = req.user.employee_id;
    if (validHeadId !== null) {
      auditEmployeeId = validHeadId;
    }

    await connection.query(
      `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
       VALUES (?, ?, 'department_created', NULL, ?, NOW())`,
      [
        auditEmployeeId,
        req.user.user_id,
        truncateString(cleanName, 255)
      ]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'Department created successfully',
      data: {
        department_id: newDeptId,
        department_name: cleanName,
        department_head_id: validHeadId
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error creating department:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create department',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * PATCH /api/admin/departments/:id
 * Admin only.
 * Body: { department_name?, department_head_id? (null clears) }
 */
const updateDepartment = async (req, res) => {
  let connection;
  try {
    const deptId = parseInt(req.params.id, 10);
    if (isNaN(deptId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid department ID'
      });
    }

    const { department_name, department_head_id } = req.body || {};

    if (department_name === undefined && department_head_id === undefined) {
      return res.status(400).json({
        success: false,
        message: 'At least one field (department_name or department_head_id) is required to update'
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [deptRows] = await connection.query(
      `SELECT department_id, department_name, department_head_id
       FROM Department
       WHERE department_id = ?
       FOR UPDATE`,
      [deptId]
    );

    if (deptRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Department not found'
      });
    }

    const currentDept = deptRows[0];
    let newName = currentDept.department_name;
    let newHeadId = currentDept.department_head_id;

    if (department_name !== undefined) {
      if (typeof department_name !== 'string') {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: 'department_name must be a string'
        });
      }

      const cleanName = department_name.trim();
      if (cleanName.length < 1 || cleanName.length > 100) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: 'department_name must be between 1 and 100 characters'
        });
      }

      if (cleanName.toLowerCase() !== currentDept.department_name.toLowerCase()) {
        const [conflictRows] = await connection.query(
          `SELECT department_id FROM Department WHERE LOWER(department_name) = LOWER(?) AND department_id != ?`,
          [cleanName, deptId]
        );

        if (conflictRows.length > 0) {
          await connection.rollback();
          return res.status(409).json({
            success: false,
            message: 'Department name already exists'
          });
        }
      }

      if (cleanName !== currentDept.department_name) {
        newName = cleanName;
        await connection.query(
          `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
           VALUES (?, ?, 'department_name', ?, ?, NOW())`,
          [
            req.user.employee_id,
            req.user.user_id,
            truncateString(currentDept.department_name, 255),
            truncateString(newName, 255)
          ]
        );
      }
    }

    if (department_head_id !== undefined) {
      if (department_head_id === null) {
        if (currentDept.department_head_id !== null) {
          newHeadId = null;
          await connection.query(
            `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
             VALUES (?, ?, 'department_head', ?, ?, NOW())`,
            [
              currentDept.department_head_id,
              req.user.user_id,
              truncateString(String(currentDept.department_head_id), 255),
              'null'
            ]
          );
        }
      } else {
        const parsedHeadId = parseInt(department_head_id, 10);
        if (isNaN(parsedHeadId)) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: 'department_head_id must be an integer or null'
          });
        }

        const [empRows] = await connection.query(
          `SELECT e.employee_id, e.full_name, e.employment_status, u.role
           FROM Employee e
           LEFT JOIN User u ON u.employee_id = e.employee_id
           WHERE e.employee_id = ?
           FOR UPDATE`,
          [parsedHeadId]
        );

        if (empRows.length === 0) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: 'Department head employee not found'
          });
        }

        const targetHead = empRows[0];
        if (targetHead.employment_status !== 'active') {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: 'Department head must be an active employee'
          });
        }

        if (targetHead.role === 'admin_manager') {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: 'Admin cannot be assigned as department head'
          });
        }

        if (parsedHeadId !== currentDept.department_head_id) {
          newHeadId = parsedHeadId;
          let oldHeadVal = null;
          if (currentDept.department_head_id !== null) {
            oldHeadVal = truncateString(String(currentDept.department_head_id), 255);
          }
          await connection.query(
            `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
             VALUES (?, ?, 'department_head', ?, ?, NOW())`,
            [
              newHeadId,
              req.user.user_id,
              oldHeadVal,
              truncateString(String(newHeadId), 255)
            ]
          );
        }
      }
    }

    await connection.query(
      `UPDATE Department SET department_name = ?, department_head_id = ? WHERE department_id = ?`,
      [newName, newHeadId, deptId]
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: 'Department updated successfully',
      data: {
        department_id: deptId,
        department_name: newName,
        department_head_id: newHeadId
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error updating department:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update department',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * POST /api/admin/teams
 * Admin only.
 * Body: { team_name, project_id?, leader_id? }
 */
const createTeam = async (req, res) => {
  let connection;
  try {
    const { team_name, project_id, leader_id } = req.body || {};

    if (!team_name || typeof team_name !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'team_name is required'
      });
    }

    const cleanName = team_name.trim();
    if (cleanName.length < 1 || cleanName.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'team_name must be between 1 and 100 characters'
      });
    }

    // Check unique case-insensitive
    const [existing] = await db.query(
      `SELECT team_id FROM Team WHERE LOWER(team_name) = LOWER(?)`,
      [cleanName]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Team name already exists'
      });
    }

    let validProjectId = null;
    if (project_id !== undefined && project_id !== null && project_id !== '') {
      const parsedProjectId = parseInt(project_id, 10);
      if (isNaN(parsedProjectId)) {
        return res.status(400).json({
          success: false,
          message: 'project_id must be a valid integer'
        });
      }

      const [projRows] = await db.query(
        `SELECT project_id FROM Projects WHERE project_id = ?`,
        [parsedProjectId]
      );

      if (projRows.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Project does not exist'
        });
      }

      validProjectId = parsedProjectId;
    }

    let validLeaderId = null;
    let leaderEmp = null;

    if (leader_id !== undefined && leader_id !== null && leader_id !== '') {
      const parsedLeaderId = parseInt(leader_id, 10);
      if (isNaN(parsedLeaderId)) {
        return res.status(400).json({
          success: false,
          message: 'leader_id must be a valid integer'
        });
      }

      const [empRows] = await db.query(
        `SELECT e.employee_id, e.full_name, e.employment_status, e.team_id, u.role
         FROM Employee e
         LEFT JOIN User u ON u.employee_id = e.employee_id
         WHERE e.employee_id = ?`,
        [parsedLeaderId]
      );

      if (empRows.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Leader employee not found'
        });
      }

      leaderEmp = empRows[0];

      if (leaderEmp.employment_status !== 'active') {
        return res.status(400).json({
          success: false,
          message: 'Leader must be an active employee'
        });
      }

      if (leaderEmp.role === 'admin_manager') {
        return res.status(400).json({
          success: false,
          message: 'Admin cannot be assigned as team leader'
        });
      }

      if (leaderEmp.role !== 'leader') {
        return res.status(400).json({
          success: false,
          message: 'Make this person a Leader in People first'
        });
      }

      const [leadingRows] = await db.query(
        `SELECT team_id FROM Team WHERE leader_id = ?`,
        [parsedLeaderId]
      );

      if (leadingRows.length > 0) {
        return res.status(409).json({
          success: false,
          message: 'Employee is already leading another team'
        });
      }

      validLeaderId = parsedLeaderId;
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [teamResult] = await connection.query(
      `INSERT INTO Team (team_name, project_id, leader_id) VALUES (?, ?, ?)`,
      [cleanName, validProjectId, validLeaderId]
    );

    const newTeamId = teamResult.insertId;

    if (validLeaderId !== null) {
      await connection.query(
        `UPDATE Employee SET team_id = ? WHERE employee_id = ?`,
        [newTeamId, validLeaderId]
      );
    }

    let auditEmpId = req.user.employee_id;
    if (validLeaderId !== null) {
      auditEmpId = validLeaderId;
    }

    await connection.query(
      `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
       VALUES (?, ?, 'team_created', NULL, ?, NOW())`,
      [
        auditEmpId,
        req.user.user_id,
        truncateString(cleanName, 255)
      ]
    );

    if (validLeaderId !== null) {
      await connection.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
         VALUES (?, ?, 'team_leader', NULL, ?, NOW())`,
        [
          validLeaderId,
          req.user.user_id,
          truncateString(String(validLeaderId), 255)
        ]
      );
    }

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'Team created successfully',
      data: {
        team_id: newTeamId,
        team_name: cleanName,
        project_id: validProjectId,
        leader_id: validLeaderId
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error creating team:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create team',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * PATCH /api/admin/teams/:id/leader
 * Admin only.
 * Body: { leader_id | null }
 */
const updateTeamLeader = async (req, res) => {
  let connection;
  try {
    const teamId = parseInt(req.params.id, 10);
    if (isNaN(teamId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid team ID'
      });
    }

    const { leader_id } = req.body || {};

    if (leader_id === undefined) {
      return res.status(400).json({
        success: false,
        message: 'leader_id is required (integer or null)'
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [teamRows] = await connection.query(
      `SELECT team_id, team_name, leader_id FROM Team WHERE team_id = ? FOR UPDATE`,
      [teamId]
    );

    if (teamRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Team not found'
      });
    }

    const currentTeam = teamRows[0];
    const oldLeaderId = currentTeam.leader_id;

    if (leader_id === null) {
      if (oldLeaderId !== null) {
        await connection.query(
          `UPDATE Team SET leader_id = NULL WHERE team_id = ?`,
          [teamId]
        );

        await connection.query(
          `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
           VALUES (?, ?, 'team_leader', ?, 'null', NOW())`,
          [
            oldLeaderId,
            req.user.user_id,
            truncateString(String(oldLeaderId), 255)
          ]
        );
      }

      await connection.commit();

      return res.status(200).json({
        success: true,
        message: 'Team leader cleared successfully',
        data: {
          team_id: teamId,
          leader_id: null
        }
      });
    }

    const parsedLeaderId = parseInt(leader_id, 10);
    if (isNaN(parsedLeaderId)) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'leader_id must be a valid integer or null'
      });
    }

    const [empRows] = await connection.query(
      `SELECT e.employee_id, e.full_name, e.employment_status, e.team_id, u.role
       FROM Employee e
       LEFT JOIN User u ON u.employee_id = e.employee_id
       WHERE e.employee_id = ?
       FOR UPDATE`,
      [parsedLeaderId]
    );

    if (empRows.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Employee not found'
      });
    }

    const targetEmp = empRows[0];

    if (targetEmp.employment_status !== 'active') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Leader must be an active employee'
      });
    }

    if (targetEmp.role === 'admin_manager') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Admin cannot be assigned as team leader'
      });
    }

    if (targetEmp.role !== 'leader') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Make this person a Leader in People first'
      });
    }

    if (targetEmp.team_id !== teamId) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Employee must belong to this team to be its leader'
      });
    }

    const [leadingOther] = await connection.query(
      `SELECT team_id, team_name FROM Team WHERE leader_id = ? AND team_id != ?`,
      [parsedLeaderId, teamId]
    );

    if (leadingOther.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'Employee is already leading another team'
      });
    }

    if (oldLeaderId !== parsedLeaderId) {
      await connection.query(
        `UPDATE Team SET leader_id = ? WHERE team_id = ?`,
        [parsedLeaderId, teamId]
      );

      let oldValStr = null;
      if (oldLeaderId !== null) {
        oldValStr = truncateString(String(oldLeaderId), 255);
      }

      await connection.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
         VALUES (?, ?, 'team_leader', ?, ?, NOW())`,
        [
          parsedLeaderId,
          req.user.user_id,
          oldValStr,
          truncateString(String(parsedLeaderId), 255)
        ]
      );
    }

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: 'Team leader updated successfully',
      data: {
        team_id: teamId,
        leader_id: parsedLeaderId
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error updating team leader:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update team leader',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * GET /api/admin/organization
 * Admin only.
 * Returns departments, teams, projects, and KPI counts with admin excluded from headcounts.
 */
const getOrganization = async (req, res) => {
  try {
    const [deptRows] = await db.query(
      `SELECT 
         d.department_id,
         d.department_name,
         d.department_head_id,
         e_head.full_name AS head_name,
         COUNT(e_member.employee_id) AS active_headcount
       FROM Department d
       LEFT JOIN Employee e_head ON d.department_head_id = e_head.employee_id
       LEFT JOIN Employee e_member ON e_member.department_id = d.department_id
         AND e_member.employment_status = 'active'
         AND NOT EXISTS (
           SELECT 1 FROM User u WHERE u.employee_id = e_member.employee_id AND u.role = 'admin_manager'
         )
       GROUP BY d.department_id, d.department_name, d.department_head_id, e_head.full_name
       ORDER BY d.department_id ASC`
    );

    const [teamRows] = await db.query(
      `SELECT 
         t.team_id,
         t.team_name,
         t.project_id,
         p.project_name,
         t.leader_id,
         e_ldr.full_name AS leader_name,
         COUNT(e_mem.employee_id) AS active_member_count
       FROM Team t
       LEFT JOIN Projects p ON t.project_id = p.project_id
       LEFT JOIN Employee e_ldr ON t.leader_id = e_ldr.employee_id
       LEFT JOIN Employee e_mem ON e_mem.team_id = t.team_id
         AND e_mem.employment_status = 'active'
         AND NOT EXISTS (
           SELECT 1 FROM User u WHERE u.employee_id = e_mem.employee_id AND u.role = 'admin_manager'
         )
       GROUP BY t.team_id, t.team_name, t.project_id, p.project_name, t.leader_id, e_ldr.full_name
       ORDER BY t.team_id ASC`
    );

    const [projRows] = await db.query(
      `SELECT 
         p.project_id,
         p.project_name,
         p.assigned_budget,
         COUNT(t.team_id) AS team_count
       FROM Projects p
       LEFT JOIN Team t ON t.project_id = p.project_id
       GROUP BY p.project_id, p.project_name, p.assigned_budget
       ORDER BY p.project_id ASC`
    );

    const departments = deptRows.map((d) => {
      let headVal = null;
      if (d.head_name) {
        headVal = d.head_name;
      }
      return {
        id: d.department_id,
        department_id: d.department_id,
        name: d.department_name,
        department_name: d.department_name,
        head: headVal,
        head_name: headVal,
        department_head_id: d.department_head_id,
        headcount: Number(d.active_headcount),
        active_headcount: Number(d.active_headcount)
      };
    });

    const teams = teamRows.map((t) => {
      let leaderVal = null;
      if (t.leader_name) {
        leaderVal = t.leader_name;
      }
      let hasLeaderBool = false;
      if (t.leader_id !== null) {
        hasLeaderBool = true;
      }
      return {
        id: t.team_id,
        team_id: t.team_id,
        name: t.team_name,
        team_name: t.team_name,
        project_id: t.project_id,
        project: t.project_name,
        project_name: t.project_name,
        leader_id: t.leader_id,
        leader: leaderVal,
        leader_name: leaderVal,
        membersCount: Number(t.active_member_count),
        member_count: Number(t.active_member_count),
        active_member_count: Number(t.active_member_count),
        has_leader: hasLeaderBool
      };
    });

    const projects = projRows.map((p) => {
      let budgetNum = 0;
      if (p.assigned_budget !== null) {
        budgetNum = Number(p.assigned_budget);
      }
      return {
        id: p.project_id,
        project_id: p.project_id,
        name: p.project_name,
        project_name: p.project_name,
        budget: budgetNum,
        assigned_budget: budgetNum,
        team_count: Number(p.team_count)
      };
    });

    let gapsCount = 0;
    for (let i = 0; i < teams.length; i = i + 1) {
      if (!teams[i].has_leader) {
        gapsCount = gapsCount + 1;
      }
    }
    for (let j = 0; j < departments.length; j = j + 1) {
      if (!departments[j].head) {
        gapsCount = gapsCount + 1;
      }
    }

    const kpis = {
      departmentsCount: departments.length,
      teamsCount: teams.length,
      projectsCount: projects.length,
      departments: departments.length,
      teams: teams.length,
      projects: projects.length,
      gapsCount: gapsCount
    };

    return res.status(200).json({
      success: true,
      data: {
        departments,
        teams,
        projects,
        kpis
      }
    });
  } catch (error) {
    console.error('Error fetching organization data:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch organization data',
      error: error.message
    });
  }
};

module.exports = {
  createDepartment,
  updateDepartment,
  createTeam,
  updateTeamLeader,
  getOrganization
};
