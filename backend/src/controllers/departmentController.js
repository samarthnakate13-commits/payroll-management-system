const db = require('../config/db');

/**
 * GET /api/departments
 * Read-only list of departments for hr and admin_manager
 * Returns { success: true, data: [{ department_id, department_name }] }
 */
const getDepartments = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT department_id, department_name FROM Department ORDER BY department_id ASC`
    );

    return res.status(200).json({
      success: true,
      data: rows
    });
  } catch (error) {
    console.error('Error fetching departments:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch departments',
      error: error.message
    });
  }
};

module.exports = {
  getDepartments
};
