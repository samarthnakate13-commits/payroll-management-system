const db = require('../config/db');
const bcrypt = require('bcrypt');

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
 * GET /api/admin/people
 * Admin only.
 * Query: search, role, team_id, department_id, status, page, limit
 */
const getPeople = async (req, res) => {
  try {
    const { search, role, team_id, department_id, status } = req.query;

    let pageNum = 1;
    if (req.query.page !== undefined && req.query.page !== '') {
      const p = parseInt(req.query.page, 10);
      if (!isNaN(p) && p > 0) {
        pageNum = p;
      }
    }

    let limitNum = 25;
    if (req.query.limit !== undefined && req.query.limit !== '') {
      const l = parseInt(req.query.limit, 10);
      if (!isNaN(l) && l > 0) {
        if (l > 100) {
          limitNum = 100;
        } else {
          limitNum = l;
        }
      }
    }

    const offset = (pageNum - 1) * limitNum;

    let whereClauses = ['1=1'];
    let queryParams = [];

    if (search !== undefined && search !== null && search.trim() !== '') {
      const cleanSearch = `%${search.trim().toLowerCase()}%`;
      whereClauses.push('(LOWER(e.full_name) LIKE ? OR LOWER(u.email) LIKE ?)');
      queryParams.push(cleanSearch);
      queryParams.push(cleanSearch);
    }

    if (role !== undefined && role !== null && role.trim() !== '') {
      whereClauses.push('u.role = ?');
      queryParams.push(role.trim().toLowerCase());
    }

    if (team_id !== undefined && team_id !== null && team_id !== '') {
      if (team_id === 'none') {
        whereClauses.push('e.team_id IS NULL');
      } else {
        const parsedTeamId = parseInt(team_id, 10);
        if (!isNaN(parsedTeamId)) {
          whereClauses.push('e.team_id = ?');
          queryParams.push(parsedTeamId);
        }
      }
    }

    if (department_id !== undefined && department_id !== null && department_id !== '') {
      if (department_id === 'none') {
        whereClauses.push('e.department_id IS NULL');
      } else {
        const parsedDeptId = parseInt(department_id, 10);
        if (!isNaN(parsedDeptId)) {
          whereClauses.push('e.department_id = ?');
          queryParams.push(parsedDeptId);
        }
      }
    }

    if (status !== undefined && status !== null && status.trim() !== '') {
      whereClauses.push('e.employment_status = ?');
      queryParams.push(status.trim().toLowerCase());
    }

    const whereSql = whereClauses.join(' AND ');

    // Count total rows matching filters
    const [countRows] = await db.query(
      `SELECT COUNT(*) AS total
       FROM Employee e
       LEFT JOIN User u ON u.employee_id = e.employee_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       LEFT JOIN Department d ON e.department_id = d.department_id
       WHERE ${whereSql}`,
      queryParams
    );

    const total = countRows[0].total;

    // Fetch data rows
    const dataParams = [...queryParams, limitNum, offset];
    const [rows] = await db.query(
      `SELECT 
         e.employee_id,
         u.user_id,
         e.full_name,
         u.email,
         u.role,
         e.team_id,
         t.team_name,
         e.department_id,
         d.department_name,
         e.designation,
         e.employment_status,
         e.date_of_joining,
         (CASE WHEN u.role = 'admin_manager' THEN 1 ELSE 0 END) AS is_admin
       FROM Employee e
       LEFT JOIN User u ON u.employee_id = e.employee_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       LEFT JOIN Department d ON e.department_id = d.department_id
       WHERE ${whereSql}
       ORDER BY e.employee_id ASC
       LIMIT ? OFFSET ?`,
      dataParams
    );

    const people = rows.map((r) => {
      let isAdminBool = false;
      if (r.is_admin === 1) {
        isAdminBool = true;
      }
      return {
        employee_id: r.employee_id,
        user_id: r.user_id,
        full_name: r.full_name,
        email: r.email,
        role: r.role,
        team_id: r.team_id,
        team_name: r.team_name,
        department_id: r.department_id,
        department_name: r.department_name,
        designation: r.designation,
        employment_status: r.employment_status,
        date_of_joining: r.date_of_joining,
        is_admin: isAdminBool
      };
    });

    const totalPages = Math.ceil(total / limitNum);

    return res.status(200).json({
      success: true,
      data: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages,
        people
      }
    });
  } catch (error) {
    console.error('Error fetching people:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch people',
      error: error.message
    });
  }
};

/**
 * POST /api/admin/people
 * Admin only.
 * Body: { full_name, email, role, team_id?, department_id?, designation?, date_of_joining?, temp_password }
 */
const createPerson = async (req, res) => {
  let connection;
  try {
    const {
      full_name,
      email,
      role,
      team_id,
      department_id,
      designation,
      date_of_joining,
      temp_password
    } = req.body || {};

    if (!full_name || typeof full_name !== 'string' || full_name.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'full_name is required'
      });
    }

    if (!email || typeof email !== 'string' || email.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'email is required'
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    if (!role || typeof role !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'role is required'
      });
    }

    const cleanRole = role.trim().toLowerCase();
    if (cleanRole === 'admin' || cleanRole === 'admin_manager') {
      return res.status(400).json({
        success: false,
        message: 'Only one company Admin account exists'
      });
    }

    const validRoles = ['employee', 'leader', 'hr'];
    if (!validRoles.includes(cleanRole)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid role: must be one of employee, leader, hr'
      });
    }

    if (!temp_password || typeof temp_password !== 'string' || temp_password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'temp_password is required and must be at least 8 characters long'
      });
    }

    // Check duplicate email
    const [existingUsers] = await db.query(
      `SELECT user_id FROM User WHERE email = ?`,
      [cleanEmail]
    );

    if (existingUsers.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      });
    }

    let validTeamId = null;
    if (cleanRole === 'employee' || cleanRole === 'leader') {
      if (team_id === undefined || team_id === null || team_id === '') {
        return res.status(400).json({
          success: false,
          message: 'team_id is required'
        });
      }

      const parsedTeamId = parseInt(team_id, 10);
      if (isNaN(parsedTeamId)) {
        return res.status(400).json({
          success: false,
          message: 'team_id must be a valid integer'
        });
      }

      const [teamRows] = await db.query(
        `SELECT team_id FROM Team WHERE team_id = ?`,
        [parsedTeamId]
      );

      if (teamRows.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Team does not exist'
        });
      }

      validTeamId = parsedTeamId;
    } else {
      if (team_id !== undefined && team_id !== null && team_id !== '') {
        const parsedTeamId = parseInt(team_id, 10);
        if (isNaN(parsedTeamId)) {
          return res.status(400).json({
            success: false,
            message: 'team_id must be a valid integer'
          });
        }

        const [teamRows] = await db.query(
          `SELECT team_id FROM Team WHERE team_id = ?`,
          [parsedTeamId]
        );

        if (teamRows.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Team does not exist'
          });
        }

        validTeamId = parsedTeamId;
      }
    }

    let validDeptId = null;
    if (cleanRole === 'employee' || cleanRole === 'leader') {
      if (department_id === undefined || department_id === null || department_id === '') {
        return res.status(400).json({
          success: false,
          message: 'department_id is required'
        });
      }

      const parsedDeptId = parseInt(department_id, 10);
      if (isNaN(parsedDeptId)) {
        return res.status(400).json({
          success: false,
          message: 'department_id must be a valid integer'
        });
      }

      const [deptRows] = await db.query(
        `SELECT department_id FROM Department WHERE department_id = ?`,
        [parsedDeptId]
      );

      if (deptRows.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Department does not exist'
        });
      }

      validDeptId = parsedDeptId;
    } else {
      if (department_id !== undefined && department_id !== null && department_id !== '') {
        const parsedDeptId = parseInt(department_id, 10);
        if (isNaN(parsedDeptId)) {
          return res.status(400).json({
            success: false,
            message: 'department_id must be a valid integer'
          });
        }

        const [deptRows] = await db.query(
          `SELECT department_id FROM Department WHERE department_id = ?`,
          [parsedDeptId]
        );

        if (deptRows.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Department does not exist'
          });
        }

        validDeptId = parsedDeptId;
      }
    }

    let cleanDesignation = null;
    if (designation !== undefined && designation !== null && typeof designation === 'string') {
      cleanDesignation = designation.trim();
    }

    let cleanDoj = null;
    if (date_of_joining !== undefined && date_of_joining !== null && typeof date_of_joining === 'string' && date_of_joining.trim().length > 0) {
      cleanDoj = date_of_joining.trim();
    }

    const passwordHash = await bcrypt.hash(temp_password, 10);

    connection = await db.getConnection();
    await connection.beginTransaction();

    let empInsertSql = `INSERT INTO Employee (full_name, designation, team_id, department_id, date_of_joining, employment_status)
                        VALUES (?, ?, ?, ?, CURDATE(), 'active')`;
    let empParams = [full_name.trim(), cleanDesignation, validTeamId, validDeptId];

    if (cleanDoj !== null) {
      empInsertSql = `INSERT INTO Employee (full_name, designation, team_id, department_id, date_of_joining, employment_status)
                      VALUES (?, ?, ?, ?, ?, 'active')`;
      empParams = [full_name.trim(), cleanDesignation, validTeamId, validDeptId, cleanDoj];
    }

    const [empResult] = await connection.query(empInsertSql, empParams);
    const newEmployeeId = empResult.insertId;

    const [userResult] = await connection.query(
      `INSERT INTO User (employee_id, email, password_hash, role)
       VALUES (?, ?, ?, ?)`,
      [newEmployeeId, cleanEmail, passwordHash, cleanRole]
    );

    const newUserId = userResult.insertId;

    // Insert LeaveBalance for current year (total_days 12)
    await connection.query(
      `INSERT INTO LeaveBalance (employee_id, year, total_days)
       VALUES (?, YEAR(CURDATE()), 12)`,
      [newEmployeeId]
    );

    // Audit log
    await connection.query(
      `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
       VALUES (?, ?, 'user_created', NULL, ?, NOW())`,
      [newEmployeeId, req.user.user_id, truncateString(cleanEmail, 255)]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'Person created successfully',
      data: {
        employee_id: newEmployeeId,
        user_id: newUserId,
        full_name: full_name.trim(),
        email: cleanEmail,
        role: cleanRole,
        team_id: validTeamId,
        department_id: validDeptId,
        designation: cleanDesignation,
        employment_status: 'active',
        is_admin: false
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error creating person:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create person',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * PATCH /api/admin/people/:employee_id/role
 * Admin only.
 * Body: { role } (employee | leader | hr)
 */
const updatePersonRole = async (req, res) => {
  let connection;
  try {
    const targetEmpId = parseInt(req.params.employee_id, 10);
    if (isNaN(targetEmpId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid employee ID'
      });
    }

    const { role } = req.body || {};

    if (!role || typeof role !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'role is required'
      });
    }

    const cleanRole = role.trim().toLowerCase();
    if (cleanRole === 'admin' || cleanRole === 'admin_manager') {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign admin role'
      });
    }

    const allowedRoles = ['employee', 'leader', 'hr'];
    if (!allowedRoles.includes(cleanRole)) {
      return res.status(400).json({
        success: false,
        message: 'role must be one of employee, leader, hr'
      });
    }

    if (targetEmpId === req.user.employee_id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Cannot change your own role'
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [userRows] = await connection.query(
      `SELECT u.user_id, u.employee_id, u.role, e.full_name
       FROM User u
       JOIN Employee e ON u.employee_id = e.employee_id
       WHERE u.employee_id = ?
       FOR UPDATE`,
      [targetEmpId]
    );

    if (userRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const targetUser = userRows[0];

    if (targetUser.role === 'admin_manager') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Cannot change the admin role'
      });
    }

    if (targetUser.user_id === req.user.user_id) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Cannot change your own role'
      });
    }

    // Demoting a leader who is Team.leader_id of a team
    if (targetUser.role === 'leader' && cleanRole !== 'leader') {
      const [leadTeamRows] = await connection.query(
        `SELECT team_id, team_name FROM Team WHERE leader_id = ?`,
        [targetEmpId]
      );

      if (leadTeamRows.length > 0) {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message: 'Reassign the team leader first'
        });
      }
    }

    // Last-Admin guard
    if (targetUser.role === 'admin_manager') {
      const [adminCountRows] = await connection.query(
        `SELECT COUNT(*) AS adminCount FROM User WHERE role = 'admin_manager'`
      );
      if (adminCountRows[0].adminCount <= 1) {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message: 'Conflict: Cannot change role of the only admin account'
        });
      }
    }

    if (targetUser.role !== cleanRole) {
      await connection.query(
        `UPDATE User SET role = ? WHERE user_id = ?`,
        [cleanRole, targetUser.user_id]
      );

      await connection.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
         VALUES (?, ?, 'role', ?, ?, NOW())`,
        [
          targetEmpId,
          req.user.user_id,
          truncateString(targetUser.role, 255),
          truncateString(cleanRole, 255)
        ]
      );
    }

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: 'Role updated successfully',
      data: {
        employee_id: targetEmpId,
        role: cleanRole
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error updating person role:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update person role',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * PATCH /api/admin/people/:employee_id/status
 * Admin only.
 * Body: { employment_status: 'active' | 'inactive' }
 */
const updatePersonStatus = async (req, res) => {
  let connection;
  try {
    const targetEmpId = parseInt(req.params.employee_id, 10);
    if (isNaN(targetEmpId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid employee ID'
      });
    }

    const { employment_status } = req.body || {};

    if (!employment_status || (employment_status !== 'active' && employment_status !== 'inactive')) {
      return res.status(400).json({
        success: false,
        message: 'employment_status must be either "active" or "inactive"'
      });
    }

    if (targetEmpId === req.user.employee_id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Cannot change your own employment status'
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [empRows] = await connection.query(
      `SELECT e.employee_id, e.employment_status, u.user_id, u.role
       FROM Employee e
       LEFT JOIN User u ON u.employee_id = e.employee_id
       WHERE e.employee_id = ?
       FOR UPDATE`,
      [targetEmpId]
    );

    if (empRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }

    const targetEmp = empRows[0];

    // Last-Admin guard
    if (targetEmp.role === 'admin_manager') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'Conflict: Cannot deactivate or change status of the admin account'
      });
    }

    // A team's current leader cannot be deactivated
    if (employment_status === 'inactive') {
      const [leadTeamRows] = await connection.query(
        `SELECT team_id, team_name FROM Team WHERE leader_id = ?`,
        [targetEmpId]
      );

      if (leadTeamRows.length > 0) {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message: 'Cannot deactivate a team leader. Reassign the team leader first.'
        });
      }
    }

    if (targetEmp.employment_status !== employment_status) {
      await connection.query(
        `UPDATE Employee SET employment_status = ? WHERE employee_id = ?`,
        [employment_status, targetEmpId]
      );

      await connection.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
         VALUES (?, ?, 'employment_status', ?, ?, NOW())`,
        [
          targetEmpId,
          req.user.user_id,
          truncateString(targetEmp.employment_status, 255),
          truncateString(employment_status, 255)
        ]
      );
    }

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: 'Employment status updated successfully',
      data: {
        employee_id: targetEmpId,
        employment_status
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error updating person status:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update person status',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * PATCH /api/admin/people/:employee_id/move
 * Admin only.
 * Body: { team_id (nullable), department_id (nullable) }
 */
const movePerson = async (req, res) => {
  let connection;
  try {
    const targetEmpId = parseInt(req.params.employee_id, 10);
    if (isNaN(targetEmpId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid employee ID'
      });
    }

    const { team_id, department_id } = req.body || {};

    if (team_id === undefined && department_id === undefined) {
      return res.status(400).json({
        success: false,
        message: 'At least one field (team_id or department_id) is required'
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [empRows] = await connection.query(
      `SELECT e.employee_id, e.team_id, e.department_id, u.role
       FROM Employee e
       LEFT JOIN User u ON u.employee_id = e.employee_id
       WHERE e.employee_id = ?
       FOR UPDATE`,
      [targetEmpId]
    );

    if (empRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }

    const currentEmp = empRows[0];

    if (currentEmp.role === 'admin_manager') {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Cannot move the Admin account'
      });
    }

    let targetTeamId = currentEmp.team_id;
    if (team_id !== undefined) {
      if (team_id === null) {
        // If employee is a current team leader, cannot be moved/unassigned
        const [leadTeamRows] = await connection.query(
          `SELECT team_id, team_name FROM Team WHERE leader_id = ?`,
          [targetEmpId]
        );

        if (leadTeamRows.length > 0) {
          await connection.rollback();
          return res.status(409).json({
            success: false,
            message: 'Cannot move a team leader to another team. Reassign the team leader first.'
          });
        }

        targetTeamId = null;
      } else {
        const parsedTeamId = parseInt(team_id, 10);
        if (isNaN(parsedTeamId)) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: 'team_id must be an integer or null'
          });
        }

        const [teamExists] = await connection.query(
          `SELECT team_id FROM Team WHERE team_id = ?`,
          [parsedTeamId]
        );

        if (teamExists.length === 0) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: 'Team does not exist'
          });
        }

        if (currentEmp.team_id !== parsedTeamId) {
          const [leadTeamRows] = await connection.query(
            `SELECT team_id, team_name FROM Team WHERE leader_id = ?`,
            [targetEmpId]
          );

          if (leadTeamRows.length > 0) {
            await connection.rollback();
            return res.status(409).json({
              success: false,
              message: 'Cannot move a team leader to another team. Reassign the team leader first.'
            });
          }
        }

        targetTeamId = parsedTeamId;
      }
    }

    let targetDeptId = currentEmp.department_id;
    if (department_id !== undefined) {
      if (department_id === null) {
        targetDeptId = null;
      } else {
        const parsedDeptId = parseInt(department_id, 10);
        if (isNaN(parsedDeptId)) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: 'department_id must be an integer or null'
          });
        }

        const [deptExists] = await connection.query(
          `SELECT department_id FROM Department WHERE department_id = ?`,
          [parsedDeptId]
        );

        if (deptExists.length === 0) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: 'Department does not exist'
          });
        }

        targetDeptId = parsedDeptId;
      }
    }

    if (team_id !== undefined && currentEmp.team_id !== targetTeamId) {
      let oldTeamVal = 'null';
      if (currentEmp.team_id !== null) {
        oldTeamVal = String(currentEmp.team_id);
      }
      let newTeamVal = 'null';
      if (targetTeamId !== null) {
        newTeamVal = String(targetTeamId);
      }

      await connection.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
         VALUES (?, ?, 'team_id', ?, ?, NOW())`,
        [targetEmpId, req.user.user_id, oldTeamVal, newTeamVal]
      );
    }

    if (department_id !== undefined && currentEmp.department_id !== targetDeptId) {
      let oldDeptVal = 'null';
      if (currentEmp.department_id !== null) {
        oldDeptVal = String(currentEmp.department_id);
      }
      let newDeptVal = 'null';
      if (targetDeptId !== null) {
        newDeptVal = String(targetDeptId);
      }

      await connection.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
         VALUES (?, ?, 'department_id', ?, ?, NOW())`,
        [targetEmpId, req.user.user_id, oldDeptVal, newDeptVal]
      );
    }

    await connection.query(
      `UPDATE Employee SET team_id = ?, department_id = ? WHERE employee_id = ?`,
      [targetTeamId, targetDeptId, targetEmpId]
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: 'Person moved successfully',
      data: {
        employee_id: targetEmpId,
        team_id: targetTeamId,
        department_id: targetDeptId
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error moving person:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to move person',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * POST /api/admin/people/:employee_id/reset-password
 * Admin only.
 * Body: { temp_password } (min 8 chars)
 */
const resetPersonPassword = async (req, res) => {
  let connection;
  try {
    const targetEmpId = parseInt(req.params.employee_id, 10);
    if (isNaN(targetEmpId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid employee ID'
      });
    }

    const { temp_password } = req.body || {};

    if (!temp_password || typeof temp_password !== 'string' || temp_password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'temp_password is required and must be at least 8 characters long'
      });
    }

    if (targetEmpId === req.user.employee_id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Cannot reset your own password via this route'
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [userRows] = await connection.query(
      `SELECT u.user_id, u.employee_id, u.email, u.role
       FROM User u
       WHERE u.employee_id = ?
       FOR UPDATE`,
      [targetEmpId]
    );

    if (userRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const targetUser = userRows[0];

    if (targetUser.user_id === req.user.user_id) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Cannot reset your own password via this route'
      });
    }

    const passwordHash = await bcrypt.hash(temp_password, 10);

    await connection.query(
      `UPDATE User SET password_hash = ? WHERE user_id = ?`,
      [passwordHash, targetUser.user_id]
    );

    // Write audit row WITHOUT password
    await connection.query(
      `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
       VALUES (?, ?, 'password_reset', NULL, 'Password reset by admin', NOW())`,
      [targetEmpId, req.user.user_id]
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: `Password reset successfully for ${targetUser.email}`,
      data: {
        employee_id: targetEmpId,
        email: targetUser.email
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error resetting password:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to reset password',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

module.exports = {
  getPeople,
  createPerson,
  updatePersonRole,
  updatePersonStatus,
  movePerson,
  resetPersonPassword
};
