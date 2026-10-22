const db = require('../config/db');
const bcrypt = require('bcrypt');

const ALLOWED_ROLES = ['employee', 'leader', 'hr', 'admin_manager'];

/**
 * POST /api/users
 * Privileged user creation (admin_manager and hr ONLY)
 *
 * Request body: { name, email, password, role, team_id, department_id }
 */
const createUser = async (req, res) => {
  let connection;
  try {
    const { name, email, password, role, team_id, department_id } = req.body;

    // 1. Validate name
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'name is required'
      });
    }

    // 2. Validate email
    if (!email || typeof email !== 'string' || email.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'email is required'
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    // 3. Validate password
    if (!password || typeof password !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'password is required'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'password must be at least 6 characters long'
      });
    }

    // 4. Validate role
    if (!role || typeof role !== 'string') {
      return res.status(400).json({
        success: false,
        message: `role is required: must be one of ${ALLOWED_ROLES.join(', ')}`
      });
    }

    const cleanRole = role.trim().toLowerCase();
    if (!ALLOWED_ROLES.includes(cleanRole)) {
      return res.status(400).json({
        success: false,
        message: `Invalid role: must be one of ${ALLOWED_ROLES.join(', ')}`
      });
    }

    // HR may create ONLY role employee or leader (403 for hr or admin_manager)
    if (req.user.role === 'hr' && cleanRole !== 'employee' && cleanRole !== 'leader') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: HR may create only employee and leader accounts'
      });
    }

    // 5. Validate team_id
    let parsedTeamId = null;
    if (cleanRole === 'employee' || cleanRole === 'leader') {
      if (team_id === undefined || team_id === null || team_id === '') {
        return res.status(400).json({
          success: false,
          message: 'team_id is required'
        });
      }

      parsedTeamId = parseInt(team_id, 10);
      if (isNaN(parsedTeamId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid team_id: must be an integer'
        });
      }

      const [teamRows] = await db.query(
        `SELECT team_id FROM Team WHERE team_id = ?`,
        [parsedTeamId]
      );

      if (teamRows.length === 0) {
        return res.status(400).json({
          success: false,
          message: `Team with ID ${parsedTeamId} not found`
        });
      }
    } else {
      if (team_id !== undefined && team_id !== null && team_id !== '') {
        parsedTeamId = parseInt(team_id, 10);
        if (isNaN(parsedTeamId)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid team_id: must be an integer'
          });
        }

        const [teamRows] = await db.query(
          `SELECT team_id FROM Team WHERE team_id = ?`,
          [parsedTeamId]
        );

        if (teamRows.length === 0) {
          return res.status(400).json({
            success: false,
            message: `Team with ID ${parsedTeamId} not found`
          });
        }
      }
    }

    // 6. Validate department_id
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
          message: 'Invalid department_id: must be an integer'
        });
      }

      const [deptRows] = await db.query(
        `SELECT department_id FROM Department WHERE department_id = ?`,
        [parsedDeptId]
      );

      if (deptRows.length === 0) {
        return res.status(400).json({
          success: false,
          message: `Department with ID ${parsedDeptId} not found`
        });
      }

      validDeptId = parsedDeptId;
    } else {
      if (department_id !== undefined && department_id !== null && department_id !== '') {
        const parsedDeptId = parseInt(department_id, 10);
        if (isNaN(parsedDeptId)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid department_id: must be an integer'
          });
        }

        const [deptRows] = await db.query(
          `SELECT department_id FROM Department WHERE department_id = ?`,
          [parsedDeptId]
        );

        if (deptRows.length === 0) {
          return res.status(400).json({
            success: false,
            message: `Department with ID ${parsedDeptId} not found`
          });
        }

        validDeptId = parsedDeptId;
      }
    }

    // 7. Check unique email in User table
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

    // 8. Hash password with bcrypt
    const passwordHash = await bcrypt.hash(password, 10);

    // 9. Execute Employee and User insert within transaction
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [empResult] = await connection.query(
      `INSERT INTO Employee (full_name, team_id, department_id, date_of_joining, employment_status)
       VALUES (?, ?, ?, CURDATE(), 'active')`,
      [name.trim(), parsedTeamId, validDeptId]
    );

    const newEmployeeId = empResult.insertId;

    const [userResult] = await connection.query(
      `INSERT INTO User (employee_id, email, password_hash, role)
       VALUES (?, ?, ?, ?)`,
      [newEmployeeId, cleanEmail, passwordHash, cleanRole]
    );

    const newUserId = userResult.insertId;

    if (cleanRole !== 'admin_manager' && cleanRole !== 'admin') {
      await connection.query(
        `INSERT INTO LeaveBalance (employee_id, year, total_days)
         VALUES (?, YEAR(CURDATE()), 12)`,
        [newEmployeeId]
      );
    }

    await connection.query(
      `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value)
       VALUES (?, ?, 'user_created', NULL, ?)`,
      [newEmployeeId, req.user.user_id, cleanEmail]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: {
        user_id: newUserId,
        employee_id: newEmployeeId,
        email: cleanEmail,
        role: cleanRole
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Create user error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create user',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * POST /api/users/:employee_id/reset-password
 * Privileged password reset (hr, admin_manager)
 * Body: { new_password } (min 8 chars, bcrypt)
 * - hr may reset only employee and leader accounts
 * - admin_manager may reset any
 * - nobody can reset their own account through this route (403)
 */
const resetPassword = async (req, res) => {
  let connection;
  try {
    const targetEmpId = parseInt(req.params.employee_id, 10);
    if (isNaN(targetEmpId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid employee_id: must be an integer'
      });
    }

    const { new_password } = req.body || {};
    if (!new_password || typeof new_password !== 'string' || new_password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'new_password is required and must be at least 8 characters long'
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    // Look up user by employee_id with SELECT ... FOR UPDATE
    const [userRows] = await connection.query(
      `SELECT user_id, employee_id, email, role FROM User WHERE employee_id = ? FOR UPDATE`,
      [targetEmpId]
    );

    if (userRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `User with employee_id ${targetEmpId} not found`
      });
    }

    const targetUser = userRows[0];

    // Nobody can reset their own account through this route (403)
    if (targetUser.user_id === req.user.user_id || targetUser.employee_id === req.user.employee_id) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You cannot reset your own password via this route'
      });
    }

    // HR may reset only employee and leader accounts; admin_manager may reset any
    if (req.user.role === 'hr' && targetUser.role !== 'employee' && targetUser.role !== 'leader') {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: 'Forbidden: HR may reset passwords for employee and leader accounts only'
      });
    }

    const passwordHash = await bcrypt.hash(new_password, 10);

    await connection.query(
      `UPDATE User SET password_hash = ? WHERE user_id = ?`,
      [passwordHash, targetUser.user_id]
    );

    await connection.query(
      `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value)
       VALUES (?, ?, 'password_reset', NULL, 'Password reset by HR/Admin')`,
      [targetUser.employee_id, req.user.user_id]
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: `Password reset successfully for ${targetUser.email}`,
      data: {
        employee_id: targetUser.employee_id,
        email: targetUser.email,
        role: targetUser.role
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Reset password error:', error);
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
  createUser,
  resetPassword
};
