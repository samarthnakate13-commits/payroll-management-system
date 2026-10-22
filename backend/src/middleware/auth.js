const jwt = require('jsonwebtoken');
require('dotenv').config();
const db = require('../config/db');

if (!process.env.JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable is missing. Server refusing to start.');
  process.exit(1);
}

/**
 * Auth middleware: verifies JWT and attaches req.user = { user_id, employee_id, role }
 */
const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  
  if (!authHeader) {
    return res.status(401).json({
      success: false,
      message: 'Access denied: No token provided'
    });
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res.status(401).json({
      success: false,
      message: 'Access denied: Invalid token format. Expected "Bearer <token>"'
    });
  }

  const token = parts[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const [rows] = await db.query(
      'SELECT u.user_id, u.employee_id, u.role, e.employment_status FROM User u LEFT JOIN Employee e ON e.employee_id = u.employee_id WHERE u.user_id = ?',
      [decoded.user_id]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Access denied: User not found'
      });
    }

    const userRow = rows[0];
    if (userRow.employment_status === 'inactive') {
      return res.status(403).json({
        success: false,
        message: 'Account is inactive. Access denied.'
      });
    }

    req.user = {
      user_id: userRow.user_id,
      employee_id: userRow.employee_id,
      role: userRow.role
    };
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Access denied: Invalid or expired token',
      error: error.message
    });
  }
};

module.exports = authenticateToken;

