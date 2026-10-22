const db = require('../config/db');

/**
 * GET /api/salary/:employee_id
 * Returns the LATEST SalaryStructure row for the specified employee (highest effective_from).
 * Role-scoped:
 * - admin_manager, hr: can view any employee_id
 * - leader: can view only employees in their team
 * - employee: can view only their own salary (targetId === req.user.employee_id)
 */
const getLatestSalaryStructure = async (req, res) => {
  try {
    const targetEmployeeId = parseInt(req.params.employee_id, 10);
    if (isNaN(targetEmployeeId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid employee ID: must be an integer'
      });
    }

    const { employee_id, role } = req.user;

    // Check employee and leader self-scoping
    if (role === 'employee' || role === 'leader') {
      if (targetEmployeeId !== employee_id) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Access denied: You can only view your own salary structure'
        });
      }
    }

    // Verify employee exists and get employee's team_id
    const [empRows] = await db.query(
      `SELECT employee_id, full_name, team_id FROM Employee WHERE employee_id = ?`,
      [targetEmployeeId]
    );

    if (empRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Employee with ID ${targetEmployeeId} not found`
      });
    }

    const targetEmployee = empRows[0];

    // Retrieve latest SalaryStructure row by effective_from DESC
    const [salaryRows] = await db.query(
      `SELECT 
        s.salary_structure_id,
        s.employee_id,
        e.full_name,
        s.basic_pay,
        s.hra,
        s.da,
        s.other_allowances,
        (s.basic_pay + s.hra + s.da + s.other_allowances) AS total_salary,
        s.effective_from
      FROM SalaryStructure s
      JOIN Employee e ON s.employee_id = e.employee_id
      WHERE s.employee_id = ?
      ORDER BY s.effective_from DESC, s.salary_structure_id DESC
      LIMIT 1`,
      [targetEmployeeId]
    );

    if (salaryRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `No salary structure found for employee ID ${targetEmployeeId}`
      });
    }

    return res.status(200).json({
      success: true,
      data: salaryRows[0]
    });
  } catch (error) {
    console.error('Error fetching latest salary structure:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch salary structure',
      error: error.message
    });
  }
};

/**
 * GET /api/salary
 * Role-scoped: hr, admin_manager
 * Returns latest structure per employee as of today (effective_from <= CURDATE()),
 * with full_name, team_name, total_salary; employees with no structure appear with null values.
 */
const getAllLatestSalary = async (req, res) => {
  try {
    const query = `
      SELECT 
        e.employee_id,
        e.full_name,
        e.team_id,
        t.team_name,
        s.salary_structure_id,
        s.basic_pay,
        s.hra,
        s.da,
        s.other_allowances,
        CASE 
          WHEN s.basic_pay IS NOT NULL 
          THEN (s.basic_pay + COALESCE(s.hra, 0) + COALESCE(s.da, 0) + COALESCE(s.other_allowances, 0))
          ELSE NULL 
        END AS total_salary,
        s.effective_from,
        s.created_by,
        s.created_at
      FROM Employee e
      LEFT JOIN Team t ON e.team_id = t.team_id
      LEFT JOIN (
        SELECT *,
               ROW_NUMBER() OVER (PARTITION BY employee_id ORDER BY effective_from DESC, salary_structure_id DESC) as rn
        FROM SalaryStructure
        WHERE effective_from <= CURDATE()
      ) s ON e.employee_id = s.employee_id AND s.rn = 1
      WHERE NOT EXISTS (
        SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
      )
      ORDER BY e.employee_id ASC
    `;

    const [rows] = await db.query(query);

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error('Error fetching all latest salaries:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch salary records',
      error: error.message
    });
  }
};

/**
 * GET /api/salary/:employee_id/history
 * Role-scoped: hr, admin_manager
 * All rows newest first incl. created_by and created_at.
 */
const getSalaryHistory = async (req, res) => {
  try {
    const targetEmployeeId = parseInt(req.params.employee_id, 10);
    if (isNaN(targetEmployeeId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid employee ID: must be an integer'
      });
    }

    // Verify employee exists
    const [empRows] = await db.query(
      `SELECT employee_id, full_name FROM Employee WHERE employee_id = ?`,
      [targetEmployeeId]
    );

    if (empRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Employee with ID ${targetEmployeeId} not found`
      });
    }

    const [rows] = await db.query(
      `SELECT 
         s.salary_structure_id,
         s.employee_id,
         e.full_name,
         s.basic_pay,
         s.hra,
         s.da,
         s.other_allowances,
         (s.basic_pay + COALESCE(s.hra, 0) + COALESCE(s.da, 0) + COALESCE(s.other_allowances, 0)) AS total_salary,
         s.effective_from,
         s.created_by,
         u.email AS created_by_email,
         e_creator.full_name AS created_by_name,
         s.created_at
       FROM SalaryStructure s
       JOIN Employee e ON s.employee_id = e.employee_id
       LEFT JOIN User u ON s.created_by = u.user_id
       LEFT JOIN Employee e_creator ON u.employee_id = e_creator.employee_id
       WHERE s.employee_id = ?
       ORDER BY s.effective_from DESC, s.salary_structure_id DESC`,
      [targetEmployeeId]
    );

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error('Error fetching salary history:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch salary history',
      error: error.message
    });
  }
};

/**
 * POST /api/salary
 * Role-scoped: hr, admin_manager
 * Body: { employee_id, basic_pay, hra, da, other_allowances, effective_from }
 * Always INSERT a new row, never update.
 * Set created_by = req.user.user_id.
 * HR cannot create a structure for their own employee_id (403); admin can.
 */
const createSalaryStructure = async (req, res) => {
  try {
    const { employee_id, basic_pay, hra, da, other_allowances, effective_from } = req.body || {};

    const targetEmpId = parseInt(employee_id, 10);
    if (isNaN(targetEmpId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid employee_id: must be an integer'
      });
    }

    // HR cannot create a structure for their own employee_id (403); admin can
    if (req.user.role === 'hr' && targetEmpId === req.user.employee_id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: HR cannot create salary structure for their own record'
      });
    }

    // Verify employee exists & fetch date_of_joining
    const [empRows] = await db.query(
      `SELECT employee_id, full_name, date_of_joining FROM Employee WHERE employee_id = ?`,
      [targetEmpId]
    );

    if (empRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Employee with ID ${targetEmpId} not found`
      });
    }

    // Admin is outside employee payroll
    const [adminUserRows] = await db.query(
      `SELECT 1 FROM User WHERE employee_id = ? AND role = 'admin_manager'`,
      [targetEmpId]
    );
    if (adminUserRows.length > 0) {
      if (req.user.role !== 'admin_manager') {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You cannot modify salary for the Admin account'
        });
      }
      return res.status(400).json({
        success: false,
        message: 'Admin is outside employee payroll'
      });
    }

    const employee = empRows[0];

    // Numbers validation: basic_pay > 0 and <= 10,000,000
    if (basic_pay === undefined || basic_pay === null || isNaN(Number(basic_pay))) {
      return res.status(400).json({
        success: false,
        message: 'basic_pay is required and must be a number'
      });
    }

    const numBasic = Number(basic_pay);
    if (numBasic <= 0 || numBasic > 10000000) {
      return res.status(400).json({
        success: false,
        message: 'basic_pay must be greater than 0 and less than or equal to 10,000,000'
      });
    }

    // others >= 0 (default 0); all numbers <= 10,000,000
    const parseAllowance = (val, name) => {
      if (val === undefined || val === null || val === '') return 0;
      const num = Number(val);
      if (isNaN(num) || num < 0 || num > 10000000) {
        throw new Error(`${name} must be greater than or equal to 0 and less than or equal to 10,000,000`);
      }
      return num;
    };

    let numHra = 0;
    let numDa = 0;
    let numOther = 0;
    try {
      numHra = parseAllowance(hra, 'hra');
      numDa = parseAllowance(da, 'da');
      numOther = parseAllowance(other_allowances, 'other_allowances');
    } catch (valErr) {
      return res.status(400).json({
        success: false,
        message: valErr.message
      });
    }

    // effective_from validation
    if (!effective_from || typeof effective_from !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(effective_from) || isNaN(new Date(effective_from).getTime())) {
      return res.status(400).json({
        success: false,
        message: 'effective_from is required and must be a valid date in YYYY-MM-DD format'
      });
    }

    // not before the employee's date_of_joining (400)
    const joinDateStr = new Date(employee.date_of_joining).toISOString().slice(0, 10);
    if (effective_from < joinDateStr) {
      return res.status(400).json({
        success: false,
        message: `effective_from cannot be before the employee's date of joining (${joinDateStr})`
      });
    }

    // later than the employee's latest existing effective_from (409 otherwise)
    const [latestRows] = await db.query(
      `SELECT effective_from FROM SalaryStructure WHERE employee_id = ? ORDER BY effective_from DESC LIMIT 1`,
      [targetEmpId]
    );

    if (latestRows.length > 0) {
      const latestExistingStr = new Date(latestRows[0].effective_from).toISOString().slice(0, 10);
      if (effective_from <= latestExistingStr) {
        return res.status(409).json({
          success: false,
          message: `effective_from must be later than the employee's latest existing effective_from date (${latestExistingStr})`
        });
      }
    }

    // Insert new row (never update)
    const [insResult] = await db.query(
      `INSERT INTO SalaryStructure (employee_id, basic_pay, hra, da, other_allowances, effective_from, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
      [targetEmpId, numBasic, numHra, numDa, numOther, effective_from, req.user.user_id]
    );

    const [createdRows] = await db.query(
      `SELECT 
         s.salary_structure_id,
         s.employee_id,
         e.full_name,
         s.basic_pay,
         s.hra,
         s.da,
         s.other_allowances,
         (s.basic_pay + COALESCE(s.hra, 0) + COALESCE(s.da, 0) + COALESCE(s.other_allowances, 0)) AS total_salary,
         s.effective_from,
         s.created_by,
         s.created_at
       FROM SalaryStructure s
       JOIN Employee e ON s.employee_id = e.employee_id
       WHERE s.salary_structure_id = ?`,
      [insResult.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Salary structure created successfully',
      data: createdRows[0]
    });
  } catch (error) {
    console.error('Error creating salary structure:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create salary structure',
      error: error.message
    });
  }
};

module.exports = {
  getLatestSalaryStructure,
  getAllLatestSalary,
  getSalaryHistory,
  createSalaryStructure
};
