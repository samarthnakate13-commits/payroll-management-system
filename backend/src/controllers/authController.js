const db = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
require('dotenv').config();

/**
 * POST /api/auth/login
 * Validates email and password against User table, returns JWT with { user_id, employee_id, role }
 */
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    const [users] = await db.query(
      `SELECT user_id, employee_id, email, password_hash, role FROM User WHERE email = ?`,
      [email.trim().toLowerCase()]
    );

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    const user = users[0];

    // Strictly compare plaintext password with stored bcrypt hash
    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Block employees whose employment_status is 'inactive'
    if (user.employee_id) {
      const [empRows] = await db.query(
        `SELECT employment_status FROM Employee WHERE employee_id = ?`,
        [user.employee_id]
      );
      if (empRows.length > 0 && empRows[0].employment_status === 'inactive') {
        return res.status(403).json({
          success: false,
          message: 'Account is inactive. Access denied.'
        });
      }
    }

    // Issue JWT containing { user_id, employee_id, role }
    const token = jwt.sign(
      {
        user_id: user.user_id,
        employee_id: user.employee_id,
        role: user.role
      },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        user_id: user.user_id,
        employee_id: user.employee_id,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during login',
      error: error.message
    });
  }
};

/**
 * POST /api/auth/register (Piece 1: Employee Self-Registration)
 * Public endpoint.
 *
 * Rules:
 * - Role is HARDCODED server-side to 'employee'
 * - Email must be unique in User table (409 on duplicate)
 * - Password required, min 6 characters (400 if missing or short)
 * - Name required (400)
 * - team_id required, must exist in Team table (400/404)
 * - Optional department_id validated if provided
 * - Bcrypt hashed password (10 salt rounds)
 * - Dual-insert wrapped in MySQL transaction (Employee + User)
 * - Returns 201 Created with { user_id, employee_id, email, role: 'employee' }
 */
const register = async (req, res) => {
  let connection;
  try {
    const { name, email, password, team_id, department_id } = req.body;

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

    // 4. Validate team_id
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

    // 5. Validate optional department_id
    let validDeptId = null;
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
        return res.status(404).json({
          success: false,
          message: `Department with ID ${parsedDeptId} not found`
        });
      }

      validDeptId = parsedDeptId;
    }

    // 6. Check unique email in User table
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

    // 7. Hash password with bcrypt
    const passwordHash = await bcrypt.hash(password, 10);

    // 8. Execute Employee and User insert within transaction
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [empResult] = await connection.query(
      `INSERT INTO Employee (full_name, team_id, department_id, date_of_joining, employment_status)
       VALUES (?, ?, ?, CURDATE(), 'active')`,
      [name.trim(), parsedTeamId, validDeptId]
    );

    const newEmployeeId = empResult.insertId;

    // Role is hardcoded server-side to 'employee'
    const [userResult] = await connection.query(
      `INSERT INTO User (employee_id, email, password_hash, role)
       VALUES (?, ?, ?, 'employee')`,
      [newEmployeeId, cleanEmail, passwordHash]
    );

    const newUserId = userResult.insertId;

    // Insert initial LeaveBalance row (12 days, current year)
    await connection.query(
      `INSERT INTO LeaveBalance (employee_id, year, total_days)
       VALUES (?, YEAR(CURDATE()), 12)`,
      [newEmployeeId]
    );

    // Insert EmployeeAudit row for the registration
    await connection.query(
      `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value)
       VALUES (?, ?, 'user_registered', NULL, 'employee')`,
      [newEmployeeId, newUserId]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'Employee registered successfully',
      data: {
        user_id: newUserId,
        employee_id: newEmployeeId,
        email: cleanEmail,
        role: 'employee'
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Registration error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to register employee',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

module.exports = {
  login,
  register
};
