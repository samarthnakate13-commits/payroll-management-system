const path = require('path');
const { execFile } = require('child_process');
const db = require('../config/db');
const {
  calculateGrossPay,
  calculatePF,
  calculateTax,
  calculateLOP,
  calculateLopDays,
  calculateStandardDeductions,
  calculateNetPay,
  getEffectiveSalaryStructure
} = require('../utils/payrollMath');

/**
 * Runs Python ML anomaly detector as a subprocess.
 * - Working dir: payroll-backend root (where .env lives)
 * - 30s timeout
 * - Logs stdout/stderr to server console
 * - Returns { ran: true, exit_code: 0 } or { ran: false, error: "..." }
 */
const runAnomalyDetector = () => {
  return new Promise((resolve) => {
    const backendRoot = path.resolve(__dirname, '..', '..');
    const scriptPath = path.join(backendRoot, 'ml', 'anomaly_detector.py');

    execFile(
      'python3',
      [scriptPath],
      {
        cwd: backendRoot,
        timeout: 30000 // 30 seconds
      },
      (error, stdout, stderr) => {
        if (stdout) {
          console.log('[AnomalyDetector stdout]:\n' + stdout);
        }
        if (stderr) {
          console.error('[AnomalyDetector stderr]:\n' + stderr);
        }

        if (error) {
          console.error('Anomaly detection execution error:', error);
          resolve({
            ran: false,
            error: error.message || 'Subprocess execution failed'
          });
          return;
        }

        resolve({
          ran: true,
          exit_code: 0
        });
      }
    );
  });
};

/**
 * Helper to check period relationship against current date.
 * Returns { isFuture: boolean, isCurrent: boolean }
 */
function checkPeriod(month, year) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  let isFuture = false;
  let isCurrent = false;

  if (year > currentYear) {
    isFuture = true;
  } else if (year === currentYear) {
    if (month > currentMonth) {
      isFuture = true;
    } else if (month === currentMonth) {
      isCurrent = true;
    }
  }

  return { isFuture, isCurrent };
}

/**
 * GET /api/payroll
 * Role-scoped payroll list:
 * - admin_manager: full company payroll records with advanced filtering, pagination, and deductions array
 * - hr: see ALL payroll records
 * - leader: see ONLY payroll records for employees in their own team
 * - employee: see ONLY their own payroll records
 */
const getPayrollRecords = async (req, res) => {
  try {
    const { employee_id, role } = req.user;
    const {
      month,
      year,
      employee_id: qEmployeeId,
      team_id,
      department_id,
      search,
      payment_state,
      page,
      limit,
      scope
    } = req.query;

    if (role === 'admin_manager') {
      let whereClause = `
        WHERE 1=1
        AND NOT EXISTS (
          SELECT 1 FROM User u_admin WHERE u_admin.employee_id = p.employee_id AND u_admin.role = 'admin_manager'
        )
      `;
      const queryParams = [];

      if (month !== undefined && month !== '') {
        const parsedMonth = parseInt(month, 10);
        if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
          return res.status(400).json({
            success: false,
            message: 'Invalid month parameter: must be an integer between 1 and 12'
          });
        }
        whereClause += ` AND p.month = ?`;
        queryParams.push(parsedMonth);
      }

      if (year !== undefined && year !== '') {
        const parsedYear = parseInt(year, 10);
        if (isNaN(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
          return res.status(400).json({
            success: false,
            message: 'Invalid year parameter: must be a valid 4-digit year'
          });
        }
        whereClause += ` AND p.year = ?`;
        queryParams.push(parsedYear);
      }

      if (qEmployeeId !== undefined && qEmployeeId !== '') {
        const parsedEmpId = parseInt(qEmployeeId, 10);
        if (isNaN(parsedEmpId)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid employee_id parameter: must be an integer'
          });
        }
        whereClause += ` AND p.employee_id = ?`;
        queryParams.push(parsedEmpId);
      }

      if (team_id !== undefined && team_id !== '') {
        const parsedTeamId = parseInt(team_id, 10);
        if (isNaN(parsedTeamId)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid team_id parameter: must be an integer'
          });
        }
        whereClause += ` AND e.team_id = ?`;
        queryParams.push(parsedTeamId);
      }

      if (department_id !== undefined && department_id !== '') {
        const parsedDeptId = parseInt(department_id, 10);
        if (isNaN(parsedDeptId)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid department_id parameter: must be an integer'
          });
        }
        whereClause += ` AND e.department_id = ?`;
        queryParams.push(parsedDeptId);
      }

      if (search !== undefined && typeof search === 'string' && search.trim() !== '') {
        whereClause += ` AND e.full_name LIKE ?`;
        queryParams.push('%' + search.trim() + '%');
      }

      if (payment_state !== undefined && payment_state !== '') {
        if (payment_state === 'awaiting') {
          whereClause += ` AND p.status = 'processed' AND p.payment_status = 'released'`;
        } else if (payment_state === 'pending') {
          whereClause += ` AND p.status = 'pending'`;
        } else if (payment_state === 'held') {
          whereClause += ` AND p.payment_status = 'held'`;
        } else if (payment_state === 'paid') {
          whereClause += ` AND p.status = 'paid'`;
        } else {
          return res.status(400).json({
            success: false,
            message: 'Invalid payment_state parameter: must be one of pending, awaiting, held, paid'
          });
        }
      }

      let pageNum = 1;
      if (page !== undefined && page !== '') {
        const parsedPage = parseInt(page, 10);
        if (!isNaN(parsedPage) && parsedPage >= 1) {
          pageNum = parsedPage;
        }
      }

      let limitNum = 50;
      if (limit !== undefined && limit !== '') {
        const parsedLimit = parseInt(limit, 10);
        if (!isNaN(parsedLimit) && parsedLimit >= 1) {
          if (parsedLimit > 200) {
            limitNum = 200;
          } else {
            limitNum = parsedLimit;
          }
        }
      }
      const offset = (pageNum - 1) * limitNum;

      const countSql = `
        SELECT COUNT(*) AS total
        FROM Payroll p
        JOIN Employee e ON p.employee_id = e.employee_id
        LEFT JOIN Team t ON e.team_id = t.team_id
        LEFT JOIN Department d ON e.department_id = d.department_id
        ${whereClause}
      `;
      const [countRows] = await db.query(countSql, queryParams);
      const totalCount = countRows[0].total;

      const dataSql = `
        SELECT 
          p.payroll_id,
          p.employee_id,
          e.full_name,
          e.full_name AS employee_name,
          e.designation,
          e.team_id,
          t.team_name,
          d.department_name,
          p.month,
          p.year,
          p.gross_pay,
          p.total_deductions,
          p.net_pay,
          p.status,
          p.payment_status,
          p.processed_by,
          p.processed_at
        FROM Payroll p
        JOIN Employee e ON p.employee_id = e.employee_id
        LEFT JOIN Team t ON e.team_id = t.team_id
        LEFT JOIN Department d ON e.department_id = d.department_id
        ${whereClause}
        ORDER BY p.year DESC, p.month DESC, p.employee_id ASC
        LIMIT ? OFFSET ?
      `;
      const [rows] = await db.query(dataSql, [...queryParams, limitNum, offset]);

      if (rows.length > 0) {
        const payrollIds = rows.map((r) => r.payroll_id);
        const [deductionRows] = await db.query(
          `SELECT payroll_id, type, amount FROM Deduction WHERE payroll_id IN (?) ORDER BY deduction_id ASC`,
          [payrollIds]
        );
        const deductionsMap = {};
        for (const d of deductionRows) {
          if (!deductionsMap[d.payroll_id]) {
            deductionsMap[d.payroll_id] = [];
          }
          deductionsMap[d.payroll_id].push({
            type: d.type,
            amount: Number(d.amount)
          });
        }
        for (const r of rows) {
          if (deductionsMap[r.payroll_id]) {
            r.deductions = deductionsMap[r.payroll_id];
          } else {
            r.deductions = [];
          }
        }
      }

      return res.status(200).json({
        success: true,
        count: rows.length,
        total: totalCount,
        page: pageNum,
        limit: limitNum,
        data: rows
      });
    }

    // Non-admin roles: preserve original query structure and response shape
    let query = `
      SELECT 
        p.payroll_id,
        p.employee_id,
        e.full_name AS employee_name,
        e.team_id,
        t.team_name,
        p.month,
        p.year,
        p.gross_pay,
        p.total_deductions,
        p.net_pay,
        p.status,
        p.payment_status,
        p.processed_by,
        u.email AS processed_by_email,
        p.processed_at
      FROM Payroll p
      JOIN Employee e ON p.employee_id = e.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      LEFT JOIN User u ON p.processed_by = u.user_id
      WHERE 1=1
    `;
    const params = [];

    if (scope === 'mine') {
      query += ` AND p.employee_id = ?`;
      params.push(employee_id);
    } else {
      if (role === 'hr') {
        // Access to all company payroll records
      } else if (role === 'leader') {
        query += ` AND p.employee_id = ?`;
        params.push(employee_id);
      } else if (role === 'employee') {
        query += ` AND p.employee_id = ?`;
        params.push(employee_id);
      } else {
        return res.status(403).json({
          success: false,
          message: `Forbidden: Unrecognized role '${role}'`
        });
      }
    }

    if (month !== undefined && month !== '') {
      const parsedMonth = parseInt(month, 10);
      if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
        return res.status(400).json({
          success: false,
          message: 'Invalid month parameter: must be an integer between 1 and 12'
        });
      }
      query += ` AND p.month = ?`;
      params.push(parsedMonth);
    }

    if (year !== undefined && year !== '') {
      const parsedYear = parseInt(year, 10);
      if (isNaN(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
        return res.status(400).json({
          success: false,
          message: 'Invalid year parameter: must be a valid 4-digit year'
        });
      }
      query += ` AND p.year = ?`;
      params.push(parsedYear);
    }

    query += ` ORDER BY p.year DESC, p.month DESC, p.employee_id ASC`;

    const [rows] = await db.query(query, params);

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error('Error fetching payroll records:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch payroll records',
      error: error.message
    });
  }
};

/**
 * POST /api/payroll/run
 * admin_manager ONLY.
 */
const runPayroll = async (req, res) => {
  let connection;
  try {
    const { month, year, confirm_current_month } = req.body;

    if (month === undefined || year === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Month and year are required in request body'
      });
    }

    const parsedMonth = parseInt(month, 10);
    const parsedYear = parseInt(year, 10);

    if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
      return res.status(400).json({
        success: false,
        message: 'Invalid month: must be an integer between 1 and 12'
      });
    }

    if (isNaN(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
      return res.status(400).json({
        success: false,
        message: 'Invalid year: must be a valid 4-digit year'
      });
    }

    // Period Guard
    const { isFuture, isCurrent } = checkPeriod(parsedMonth, parsedYear);

    if (isFuture) {
      return res.status(400).json({
        success: false,
        message: 'Cannot run payroll for a future month'
      });
    }

    if (isCurrent) {
      if (confirm_current_month !== true) {
        return res.status(409).json({
          success: false,
          code: 'CONFIRM_CURRENT_MONTH',
          message: 'This month is not over yet. Send confirm_current_month: true to run it anyway'
        });
      }
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    // Check existing records
    const [existing] = await connection.query(
      `SELECT payroll_id, employee_id, gross_pay FROM Payroll WHERE month = ? AND year = ?`,
      [parsedMonth, parsedYear]
    );

    const alreadyExistingCount = existing.length;

    // Update pending records to processed
    if (alreadyExistingCount > 0) {
      await connection.query(
        `UPDATE Payroll
         SET status = 'processed', processed_by = ?, processed_at = NOW()
         WHERE month = ? AND year = ? AND status = 'pending'`,
        [req.user.user_id, parsedMonth, parsedYear]
      );
    }

    // Find active non-admin employees who have NO Payroll row for month/year
    const [missingEmployees] = await connection.query(
      `SELECT e.employee_id, e.full_name
       FROM Employee e
       WHERE e.employment_status = 'active'
         AND NOT EXISTS (
           SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
         )
         AND NOT EXISTS (
           SELECT 1 FROM Payroll p WHERE p.employee_id = e.employee_id AND p.month = ? AND p.year = ?
         )
       ORDER BY e.employee_id ASC`,
      [parsedMonth, parsedYear]
    );

    let createdCount = 0;
    const newlyCreatedPayrolls = [];
    const skippedNoSalary = [];

    for (const emp of missingEmployees) {
      const salaryStruct = await getEffectiveSalaryStructure(connection, emp.employee_id, parsedMonth, parsedYear);

      if (salaryStruct) {
        const gross_pay = calculateGrossPay(salaryStruct);
        const pf = calculatePF(gross_pay);
        const tax = calculateTax(gross_pay);
        const standardDeductions = calculateStandardDeductions(pf, tax);
        const net_pay = calculateNetPay(gross_pay, standardDeductions);

        const [ins] = await connection.query(
          `INSERT INTO Payroll (employee_id, month, year, gross_pay, total_deductions, net_pay, status, processed_by, processed_at, payment_status)
           VALUES (?, ?, ?, ?, ?, ?, 'processed', ?, NOW(), 'released')`,
          [emp.employee_id, parsedMonth, parsedYear, gross_pay, standardDeductions, net_pay, req.user.user_id]
        );

        const newPayrollId = ins.insertId;

        await connection.query(
          `INSERT INTO Deduction (payroll_id, type, amount) VALUES (?, 'PF', ?), (?, 'Tax', ?)`,
          [newPayrollId, pf, newPayrollId, tax]
        );

        newlyCreatedPayrolls.push({
          payroll_id: newPayrollId,
          employee_id: emp.employee_id,
          gross_pay: gross_pay
        });

        createdCount++;
      } else {
        skippedNoSalary.push({
          employee_id: emp.employee_id,
          full_name: emp.full_name
        });
      }
    }

    // Loss of Pay (LOP) calculation for newly created payroll rows in this run (re-run does not recalculate existing rows)
    for (const p of newlyCreatedPayrolls) {
      const lop_days = await calculateLopDays(connection, p.employee_id, parsedMonth, parsedYear);

      if (lop_days > 0) {
        const lop_amount = calculateLOP(p.gross_pay, lop_days);
        await connection.query(
          `INSERT INTO Deduction (payroll_id, type, amount) VALUES (?, 'Loss of pay', ?)`,
          [p.payroll_id, lop_amount]
        );
      }

      const [sumRows] = await connection.query(
        `SELECT COALESCE(SUM(amount), 0) AS total_ded FROM Deduction WHERE payroll_id = ?`,
        [p.payroll_id]
      );

      const total_deductions = Number(sumRows[0].total_ded);
      const net_pay = calculateNetPay(Number(p.gross_pay), total_deductions);

      await connection.query(
        `UPDATE Payroll SET total_deductions = ?, net_pay = ? WHERE payroll_id = ?`,
        [total_deductions, net_pay, p.payroll_id]
      );
    }

    // Fetch all payroll rows for this month/year for anomaly detection and response
    const [allPayrolls] = await connection.query(
      `SELECT payroll_id, employee_id, gross_pay, status, payment_status
       FROM Payroll
       WHERE month = ? AND year = ?
       ORDER BY payroll_id ASC`,
      [parsedMonth, parsedYear]
    );

    // Identify inactive non-admin employees without payroll for this month/year
    const [inactiveEmployees] = await connection.query(
      `SELECT e.employee_id, e.full_name
       FROM Employee e
       WHERE e.employment_status != 'active'
         AND NOT EXISTS (
           SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
         )
         AND NOT EXISTS (
           SELECT 1 FROM Payroll p WHERE p.employee_id = e.employee_id AND p.month = ? AND p.year = ?
         )
       ORDER BY e.employee_id ASC`,
      [parsedMonth, parsedYear]
    );

    const skippedInactive = [];
    for (const inEmp of inactiveEmployees) {
      skippedInactive.push({
        employee_id: inEmp.employee_id,
        full_name: inEmp.full_name
      });
    }

    await connection.commit();

    // ML anomaly detector subprocess
    const anomalyDetection = await runAnomalyDetector();

    let messageText = '';
    if (allPayrolls.length === 0) {
      messageText = 'No payroll records for month ' + parsedMonth + '/' + parsedYear;
    } else {
      if (createdCount > 0) {
        messageText = 'Created ' + createdCount + ' payroll record(s); ' + alreadyExistingCount + ' already existed for month ' + parsedMonth + '/' + parsedYear;
      } else {
        messageText = 'No new payroll records; ' + alreadyExistingCount + ' already existed for month ' + parsedMonth + '/' + parsedYear;
      }
    }

    return res.status(200).json({
      success: true,
      message: messageText,
      anomaly_detection: anomalyDetection,
      data: {
        created: createdCount,
        already_existing: alreadyExistingCount,
        skipped_no_salary: skippedNoSalary,
        skipped_inactive: skippedInactive,
        total_processed: allPayrolls.length,
        anomaly_detection: anomalyDetection
      }
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackErr) {
        console.error('Rollback error:', rollbackErr);
      }
    }
    console.error('Error running payroll:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to run payroll processing',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * PATCH /api/payroll/:id/mark-paid
 * admin_manager ONLY.
 * Marks a single processed & released payroll row as 'paid'.
 */
const markPayrollPaidById = async (req, res) => {
  let connection;
  try {
    const payrollId = parseInt(req.params.id, 10);
    if (isNaN(payrollId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payroll ID: must be an integer'
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT payroll_id, employee_id, month, year, status, payment_status
       FROM Payroll
       WHERE payroll_id = ?
       FOR UPDATE`,
      [payrollId]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Payroll record not found'
      });
    }

    const row = rows[0];

    if (row.payment_status === 'held') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'Payment is on hold'
      });
    }

    if (row.status === 'paid') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'Payroll is already marked as paid'
      });
    }

    if (row.status !== 'processed') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'Payroll must be in processed status to mark as paid'
      });
    }

    // Valid: status is processed and payment_status is released
    await connection.query(
      `UPDATE Payroll SET status = 'paid' WHERE payroll_id = ?`,
      [payrollId]
    );

    const auditNewValue = 'paid ' + row.month + '/' + row.year;
    await connection.query(
      `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
       VALUES (?, ?, 'payroll_paid', 'processed', ?, NOW())`,
      [row.employee_id, req.user.user_id, auditNewValue]
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: 'Payroll marked as paid successfully',
      data: {
        payroll_id: row.payroll_id,
        employee_id: row.employee_id,
        status: 'paid'
      }
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackErr) {
        console.error('Rollback error:', rollbackErr);
      }
    }
    console.error('Error marking payroll as paid:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to mark payroll as paid',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * POST /api/payroll/mark-paid
 * admin_manager ONLY.
 * Marks ALL rows for that month and year that are 'processed' AND 'released'.
 */
const markPayrollPaidBulk = async (req, res) => {
  let connection;
  try {
    const { month, year } = req.body;

    if (month === undefined || year === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Month and year are required in request body'
      });
    }

    const parsedMonth = parseInt(month, 10);
    const parsedYear = parseInt(year, 10);

    if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
      return res.status(400).json({
        success: false,
        message: 'Invalid month: must be an integer between 1 and 12'
      });
    }

    if (isNaN(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
      return res.status(400).json({
        success: false,
        message: 'Invalid year: must be a valid 4-digit year'
      });
    }

    const { isFuture } = checkPeriod(parsedMonth, parsedYear);
    if (isFuture) {
      return res.status(400).json({
        success: false,
        message: 'Cannot mark payroll as paid for a future month'
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT payroll_id, employee_id, month, year, status, payment_status
       FROM Payroll
       WHERE month = ? AND year = ?
       FOR UPDATE`,
      [parsedMonth, parsedYear]
    );

    let marked_paid = 0;
    let skipped_held = 0;
    let skipped_not_processed = 0;
    let already_paid = 0;

    for (const r of rows) {
      if (r.status === 'paid') {
        already_paid++;
      } else if (r.payment_status === 'held') {
        skipped_held++;
      } else if (r.status !== 'processed') {
        skipped_not_processed++;
      } else if (r.status === 'processed' && r.payment_status === 'released') {
        await connection.query(
          `UPDATE Payroll SET status = 'paid' WHERE payroll_id = ?`,
          [r.payroll_id]
        );

        const auditNewValue = 'paid ' + r.month + '/' + r.year;
        await connection.query(
          `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
           VALUES (?, ?, 'payroll_paid', 'processed', ?, NOW())`,
          [r.employee_id, req.user.user_id, auditNewValue]
        );

        marked_paid++;
      } else {
        skipped_not_processed++;
      }
    }

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: `Marked ${marked_paid} payroll record(s) as paid`,
      data: {
        marked_paid,
        skipped_held,
        skipped_not_processed,
        already_paid
      }
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackErr) {
        console.error('Rollback error:', rollbackErr);
      }
    }
    console.error('Error in bulk mark paid:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to mark payroll records as paid in bulk',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * GET /api/payroll/overview?month=&year=
 * admin_manager ONLY.
 * Returns executive overview, salary distributions, breakdown by team/dept, LOP, 6m trend, and 3m forecast.
 */
const getPayrollOverview = async (req, res) => {
  try {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;

    let parsedMonth = null;
    let parsedYear = null;

    if (req.query.month !== undefined && req.query.month !== null && req.query.month !== '') {
      const m = Number(req.query.month);
      if (!Number.isInteger(m) || m < 1 || m > 12) {
        return res.status(400).json({
          success: false,
          message: 'Invalid month: must be an integer between 1 and 12'
        });
      }
      parsedMonth = m;
    }

    if (req.query.year !== undefined && req.query.year !== null && req.query.year !== '') {
      const y = Number(req.query.year);
      if (!Number.isInteger(y) || y < 1900 || y > 2100) {
        return res.status(400).json({
          success: false,
          message: 'Invalid year: must be a valid integer year'
        });
      }
      parsedYear = y;
    }

    // Default month/year: latest month <= current calendar month that has Payroll rows
    if (parsedMonth === null || parsedYear === null) {
      const [defaultRows] = await db.query(`
        SELECT p.month, p.year
        FROM Payroll p
        WHERE (p.year < ? OR (p.year = ? AND p.month <= ?))
          AND NOT EXISTS (
            SELECT 1 FROM User u WHERE u.employee_id = p.employee_id AND u.role = 'admin_manager'
          )
        GROUP BY p.year, p.month
        ORDER BY p.year DESC, p.month DESC
        LIMIT 1
      `, [curYear, curYear, curMonth]);

      if (defaultRows.length > 0) {
        if (parsedMonth === null) {
          parsedMonth = parseInt(defaultRows[0].month, 10);
        }
        if (parsedYear === null) {
          parsedYear = parseInt(defaultRows[0].year, 10);
        }
      } else {
        if (parsedMonth === null) {
          parsedMonth = curMonth;
        }
        if (parsedYear === null) {
          parsedYear = curYear;
        }
      }
    }

    const selectedMonth = parsedMonth;
    const selectedYear = parsedYear;

    // 1. All available months up to and including current calendar month (future excluded), newest first
    const [monthRows] = await db.query(`
      SELECT p.month, p.year
      FROM Payroll p
      WHERE (p.year < ? OR (p.year = ? AND p.month <= ?))
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = p.employee_id AND u.role = 'admin_manager'
        )
      GROUP BY p.year, p.month
      ORDER BY p.year DESC, p.month DESC
    `, [curYear, curYear, curMonth]);

    const months = [];
    let mi = 0;
    while (mi < monthRows.length) {
      months.push({
        month: parseInt(monthRows[mi].month, 10),
        year: parseInt(monthRows[mi].year, 10)
      });
      mi += 1;
    }

    // 2. Overview for the selected month
    const [overviewRows] = await db.query(`
      SELECT 
        COUNT(DISTINCT p.employee_id) AS employee_count,
        COALESCE(SUM(p.gross_pay), 0) AS total_gross,
        COALESCE(SUM(p.total_deductions), 0) AS total_deductions,
        COALESCE(SUM(p.net_pay), 0) AS net_payable
      FROM Payroll p
      WHERE p.month = ? AND p.year = ?
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = p.employee_id AND u.role = 'admin_manager'
        )
    `, [selectedMonth, selectedYear]);

    let employee_count = 0;
    let total_gross = 0;
    let total_deductions = 0;
    let net_payable = 0;
    let exists = false;

    if (overviewRows.length > 0) {
      employee_count = parseInt(overviewRows[0].employee_count, 10) || 0;
      total_gross = parseFloat(overviewRows[0].total_gross) || 0;
      total_deductions = parseFloat(overviewRows[0].total_deductions) || 0;
      net_payable = parseFloat(overviewRows[0].net_payable) || 0;
      if (employee_count > 0) {
        exists = true;
      }
    }

    const overview = {
      total_gross: total_gross,
      total_deductions: total_deductions,
      net_payable: net_payable,
      employee_count: employee_count
    };

    const selected = {
      month: selectedMonth,
      year: selectedYear,
      exists: exists
    };

    // 3. Salary ranges via SQL CASE
    const [rangeRows] = await db.query(`
      SELECT 
        COALESCE(SUM(CASE WHEN p.gross_pay < 40000 THEN 1 ELSE 0 END), 0) AS under_40k,
        COALESCE(SUM(CASE WHEN p.gross_pay >= 40000 AND p.gross_pay < 60000 THEN 1 ELSE 0 END), 0) AS range_40k_60k,
        COALESCE(SUM(CASE WHEN p.gross_pay >= 60000 AND p.gross_pay < 80000 THEN 1 ELSE 0 END), 0) AS range_60k_80k,
        COALESCE(SUM(CASE WHEN p.gross_pay >= 80000 AND p.gross_pay < 100000 THEN 1 ELSE 0 END), 0) AS range_80k_1l,
        COALESCE(SUM(CASE WHEN p.gross_pay >= 100000 THEN 1 ELSE 0 END), 0) AS range_1l_above
      FROM Payroll p
      WHERE p.month = ? AND p.year = ?
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = p.employee_id AND u.role = 'admin_manager'
        )
    `, [selectedMonth, selectedYear]);

    let under40k = 0;
    let r40k60k = 0;
    let r60k80k = 0;
    let r80k1l = 0;
    let r1lAbove = 0;

    if (rangeRows.length > 0) {
      under40k = parseInt(rangeRows[0].under_40k, 10) || 0;
      r40k60k = parseInt(rangeRows[0].range_40k_60k, 10) || 0;
      r60k80k = parseInt(rangeRows[0].range_60k_80k, 10) || 0;
      r80k1l = parseInt(rangeRows[0].range_80k_1l, 10) || 0;
      r1lAbove = parseInt(rangeRows[0].range_1l_above, 10) || 0;
    }

    const salary_ranges = [
      { range: 'Under 40K', count: under40k },
      { range: '40K-60K', count: r40k60k },
      { range: '60K-80K', count: r60k80k },
      { range: '80K-1L', count: r80k1l },
      { range: '1L and above', count: r1lAbove }
    ];

    // 4. By team
    const by_team = [];
    if (exists) {
      const [teamRows] = await db.query(`
        SELECT 
          t.team_id AS id,
          COALESCE(t.team_name, 'No team') AS name,
          COUNT(DISTINCT p.employee_id) AS members,
          COALESCE(SUM(p.gross_pay), 0) AS gross,
          COALESCE(SUM(p.net_pay), 0) AS net
        FROM Payroll p
        JOIN Employee e ON p.employee_id = e.employee_id
        LEFT JOIN Team t ON e.team_id = t.team_id
        WHERE p.month = ? AND p.year = ?
          AND NOT EXISTS (
            SELECT 1 FROM User u WHERE u.employee_id = p.employee_id AND u.role = 'admin_manager'
          )
        GROUP BY t.team_id, t.team_name
        ORDER BY (CASE WHEN t.team_id IS NULL THEN 1 ELSE 0 END), t.team_name ASC
      `, [selectedMonth, selectedYear]);

      let ti = 0;
      while (ti < teamRows.length) {
        const tr = teamRows[ti];
        const members = parseInt(tr.members, 10) || 0;
        let shouldInclude = true;
        if (tr.id === null && members === 0) {
          shouldInclude = false;
        }

        if (shouldInclude) {
          let teamId = null;
          if (tr.id !== null && tr.id !== undefined) {
            teamId = parseInt(tr.id, 10);
          }
          by_team.push({
            id: teamId,
            name: tr.name,
            members: members,
            gross: parseFloat(tr.gross) || 0,
            net: parseFloat(tr.net) || 0
          });
        }
        ti += 1;
      }
    }

    // 5. By department
    const by_department = [];
    if (exists) {
      const [deptRows] = await db.query(`
        SELECT 
          d.department_id AS id,
          COALESCE(d.department_name, 'No department') AS name,
          COUNT(DISTINCT p.employee_id) AS members,
          COALESCE(SUM(p.gross_pay), 0) AS gross,
          COALESCE(SUM(p.net_pay), 0) AS net
        FROM Payroll p
        JOIN Employee e ON p.employee_id = e.employee_id
        LEFT JOIN Department d ON e.department_id = d.department_id
        WHERE p.month = ? AND p.year = ?
          AND NOT EXISTS (
            SELECT 1 FROM User u WHERE u.employee_id = p.employee_id AND u.role = 'admin_manager'
          )
        GROUP BY d.department_id, d.department_name
        ORDER BY (CASE WHEN d.department_id IS NULL THEN 1 ELSE 0 END), d.department_name ASC
      `, [selectedMonth, selectedYear]);

      let di = 0;
      while (di < deptRows.length) {
        const dr = deptRows[di];
        const members = parseInt(dr.members, 10) || 0;
        let shouldInclude = true;
        if (dr.id === null && members === 0) {
          shouldInclude = false;
        }

        if (shouldInclude) {
          let deptId = null;
          if (dr.id !== null && dr.id !== undefined) {
            deptId = parseInt(dr.id, 10);
          }
          by_department.push({
            id: deptId,
            name: dr.name,
            members: members,
            gross: parseFloat(dr.gross) || 0,
            net: parseFloat(dr.net) || 0
          });
        }
        di += 1;
      }
    }

    // 6. Loss of pay (LOP)
    let lop_employee_count = 0;
    let lop_total_amount = 0;

    const [lopRows] = await db.query(`
      SELECT 
        COUNT(DISTINCT p.employee_id) AS employee_count,
        COALESCE(SUM(d.amount), 0) AS total_amount
      FROM Deduction d
      JOIN Payroll p ON d.payroll_id = p.payroll_id
      WHERE p.month = ? AND p.year = ?
        AND d.type = 'Loss of pay'
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = p.employee_id AND u.role = 'admin_manager'
        )
    `, [selectedMonth, selectedYear]);

    if (lopRows.length > 0) {
      lop_employee_count = parseInt(lopRows[0].employee_count, 10) || 0;
      lop_total_amount = parseFloat(lopRows[0].total_amount) || 0;
    }

    const lop = {
      employee_count: lop_employee_count,
      total_amount: lop_total_amount
    };

    // 7. Trend last 6 months up to selected month
    const [trendRows] = await db.query(`
      SELECT 
        p.year,
        p.month,
        COALESCE(SUM(p.gross_pay), 0) AS gross_total,
        COALESCE(SUM(p.net_pay), 0) AS net_total,
        COUNT(DISTINCT p.employee_id) AS employee_count
      FROM Payroll p
      WHERE (p.year < ? OR (p.year = ? AND p.month <= ?))
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = p.employee_id AND u.role = 'admin_manager'
        )
      GROUP BY p.year, p.month
      ORDER BY p.year DESC, p.month DESC
      LIMIT 6
    `, [selectedYear, selectedYear, selectedMonth]);

    const trend_6m = [];
    let tri = 0;
    while (tri < trendRows.length) {
      trend_6m.push({
        year: parseInt(trendRows[tri].year, 10),
        month: parseInt(trendRows[tri].month, 10),
        gross_total: parseFloat(trendRows[tri].gross_total) || 0,
        net_total: parseFloat(trendRows[tri].net_total) || 0,
        employee_count: parseInt(trendRows[tri].employee_count, 10) || 0
      });
      tri += 1;
    }
    trend_6m.reverse();

    // 8. Forecast window function (3-month moving average)
    let estimated_gross = 0;
    let estimated_net = 0;
    let diff_percent = null;
    let months_used = 0;
    let available = false;

    if (exists) {
      const [forecastRows] = await db.query(`
        WITH MonthlyTotals AS (
          SELECT 
            p.year,
            p.month,
            COALESCE(SUM(p.gross_pay), 0) AS gross_total,
            COALESCE(SUM(p.net_pay), 0) AS net_total
          FROM Payroll p
          WHERE (p.year < ? OR (p.year = ? AND p.month <= ?))
            AND NOT EXISTS (
              SELECT 1 FROM User u WHERE u.employee_id = p.employee_id AND u.role = 'admin_manager'
            )
          GROUP BY p.year, p.month
        ),
        Windowed AS (
          SELECT 
            year,
            month,
            gross_total,
            net_total,
            AVG(gross_total) OVER (ORDER BY year, month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS est_gross,
            AVG(net_total) OVER (ORDER BY year, month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS est_net,
            COUNT(*) OVER (ORDER BY year, month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS months_used
          FROM MonthlyTotals
        )
        SELECT * FROM Windowed ORDER BY year DESC, month DESC LIMIT 1;
      `, [selectedYear, selectedYear, selectedMonth]);

      if (forecastRows.length > 0) {
        const fr = forecastRows[0];
        months_used = parseInt(fr.months_used, 10) || 0;
        estimated_gross = Math.round((parseFloat(fr.est_gross) || 0) * 100) / 100;
        estimated_net = Math.round((parseFloat(fr.est_net) || 0) * 100) / 100;

        if (months_used >= 2) {
          available = true;
        }

        if (total_gross > 0) {
          const diff = ((estimated_gross - total_gross) / total_gross) * 100;
          diff_percent = Math.round(diff * 10) / 10;
        }
      }
    }

    const forecast = {
      estimated_gross: estimated_gross,
      estimated_net: estimated_net,
      diff_percent: diff_percent,
      months_used: months_used,
      available: available
    };

    return res.status(200).json({
      success: true,
      data: {
        months: months,
        selected: selected,
        overview: overview,
        salary_ranges: salary_ranges,
        by_team: by_team,
        by_department: by_department,
        lop: lop,
        trend_6m: trend_6m,
        forecast: forecast
      }
    });
  } catch (error) {
    console.error('Error fetching payroll overview:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch payroll overview',
      error: error.message
    });
  }
};

/**
 * GET /api/payroll/preflight?month=&year=
 * admin_manager ONLY. Read-only checks.
 */
const getPreflight = async (req, res) => {
  try {
    const { month, year } = req.query;

    if (month === undefined || year === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Month and year are required query parameters'
      });
    }

    const parsedMonth = parseInt(month, 10);
    const parsedYear = parseInt(year, 10);

    if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
      return res.status(400).json({
        success: false,
        message: 'Invalid month: must be an integer between 1 and 12'
      });
    }

    if (isNaN(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
      return res.status(400).json({
        success: false,
        message: 'Invalid year: must be a valid 4-digit year'
      });
    }

    const checks = [];

    // 1. Period check
    const { isFuture, isCurrent } = checkPeriod(parsedMonth, parsedYear);
    let periodStatus = 'ok';
    let periodCount = 0;
    if (isFuture) {
      periodStatus = 'block';
      periodCount = 1;
    } else if (isCurrent) {
      periodStatus = 'warn';
      periodCount = 1;
    }

    checks.push({
      key: 'period',
      label: 'Payroll period validity',
      status: periodStatus,
      count: periodCount
    });

    // 2. Active non-admin employees with no structure by STEP 2 rule
    const [noSalaryRows] = await db.query(
      `SELECT e.employee_id, e.full_name
       FROM Employee e
       WHERE e.employment_status = 'active'
         AND NOT EXISTS (
           SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
         )
         AND NOT EXISTS (
           SELECT 1 FROM SalaryStructure ss
           WHERE ss.employee_id = e.employee_id
             AND ss.effective_from <= LAST_DAY(CONCAT(?, '-', LPAD(?, 2, '00'), '-01'))
         )
       ORDER BY e.employee_id ASC`,
      [parsedYear, parsedMonth]
    );

    let noSalaryStatus = 'ok';
    if (noSalaryRows.length > 0) {
      noSalaryStatus = 'warn';
    }
    checks.push({
      key: 'no_salary_structure',
      label: 'Employees with no salary structure',
      status: noSalaryStatus,
      count: noSalaryRows.length,
      items: noSalaryRows.slice(0, 10).map((r) => r.full_name)
    });

    // 3. Missing from run: eligible employees (STEP 3b rules) with no Payroll row
    const [missingRows] = await db.query(
      `SELECT e.employee_id, e.full_name
       FROM Employee e
       WHERE e.employment_status = 'active'
         AND NOT EXISTS (
           SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
         )
         AND EXISTS (
           SELECT 1 FROM SalaryStructure ss
           WHERE ss.employee_id = e.employee_id
             AND ss.effective_from <= LAST_DAY(CONCAT(?, '-', LPAD(?, 2, '00'), '-01'))
         )
         AND NOT EXISTS (
           SELECT 1 FROM Payroll p
           WHERE p.employee_id = e.employee_id AND p.month = ? AND p.year = ?
         )
       ORDER BY e.employee_id ASC`,
      [parsedYear, parsedMonth, parsedMonth, parsedYear]
    );

    const [existingCountRows] = await db.query(
      `SELECT COUNT(*) AS cnt FROM Payroll WHERE month = ? AND year = ?`,
      [parsedMonth, parsedYear]
    );
    const existingRunCount = existingCountRows[0].cnt;

    let missingStatus = 'ok';
    if (existingRunCount > 0) {
      if (missingRows.length > 0) {
        missingStatus = 'warn';
      }
    }
    checks.push({
      key: 'missing_from_run',
      label: 'Eligible employees missing from run',
      status: missingStatus,
      count: missingRows.length,
      items: missingRows.slice(0, 10).map((r) => r.full_name)
    });

    // 4. Unreviewed anomalies: AnomalyFlag status 'pending' on payrolls of that month
    const [anomalyRows] = await db.query(
      `SELECT af.flag_id, e.full_name
       FROM AnomalyFlag af
       JOIN Payroll p ON af.payroll_id = p.payroll_id
       JOIN Employee e ON p.employee_id = e.employee_id
       WHERE p.month = ? AND p.year = ? AND af.status = 'pending'
       ORDER BY af.flag_id ASC`,
      [parsedMonth, parsedYear]
    );

    let anomalyStatus = 'ok';
    if (anomalyRows.length > 0) {
      anomalyStatus = 'warn';
    }
    checks.push({
      key: 'unreviewed_anomalies',
      label: 'Unreviewed payroll anomalies',
      status: anomalyStatus,
      count: anomalyRows.length,
      items: anomalyRows.slice(0, 10).map((r) => r.full_name)
    });

    // 5. Held payments: Payroll rows of that month with payment_status 'held'
    const [heldRows] = await db.query(
      `SELECT p.payroll_id, e.full_name
       FROM Payroll p
       JOIN Employee e ON p.employee_id = e.employee_id
       WHERE p.month = ? AND p.year = ? AND p.payment_status = 'held'
       ORDER BY p.payroll_id ASC`,
      [parsedMonth, parsedYear]
    );

    let heldStatus = 'ok';
    if (heldRows.length > 0) {
      heldStatus = 'warn';
    }
    checks.push({
      key: 'held_payments',
      label: 'Payments on hold',
      status: heldStatus,
      count: heldRows.length,
      items: heldRows.slice(0, 10).map((r) => r.full_name)
    });

    // 6. Pending leave: Leave_Request status 'pending' overlapping that month for non-admin
    const [pendingLeaveRows] = await db.query(
      `SELECT lr.leave_id, e.full_name
       FROM Leave_Request lr
       JOIN Employee e ON lr.employee_id = e.employee_id
       WHERE lr.status = 'pending'
         AND lr.start_date <= LAST_DAY(CONCAT(?, '-', LPAD(?, 2, '00'), '-01'))
         AND lr.end_date >= STR_TO_DATE(CONCAT(?, '-', LPAD(?, 2, '00'), '-01'), '%Y-%m-%d')
         AND NOT EXISTS (
           SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
         )
       ORDER BY lr.leave_id ASC`,
      [parsedYear, parsedMonth, parsedYear, parsedMonth]
    );

    let pendingLeaveStatus = 'ok';
    if (pendingLeaveRows.length > 0) {
      pendingLeaveStatus = 'warn';
    }
    checks.push({
      key: 'pending_leave',
      label: 'Pending leave requests',
      status: pendingLeaveStatus,
      count: pendingLeaveRows.length,
      items: pendingLeaveRows.slice(0, 10).map((r) => r.full_name)
    });

    // 7. Pending corrections: AttendanceCorrectionRequest status 'pending' with date in that month
    const [correctionRows] = await db.query(
      `SELECT acr.request_id, e.full_name
       FROM AttendanceCorrectionRequest acr
       JOIN Employee e ON acr.employee_id = e.employee_id
       WHERE acr.status = 'pending'
         AND MONTH(acr.date) = ?
         AND YEAR(acr.date) = ?
         AND NOT EXISTS (
           SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
         )
       ORDER BY acr.request_id ASC`,
      [parsedMonth, parsedYear]
    );

    let correctionStatus = 'ok';
    if (correctionRows.length > 0) {
      correctionStatus = 'warn';
    }
    checks.push({
      key: 'pending_corrections',
      label: 'Pending attendance corrections',
      status: correctionStatus,
      count: correctionRows.length,
      items: correctionRows.slice(0, 10).map((r) => r.full_name)
    });

    // 8. No leave balance: active non-admin employees with no LeaveBalance row for that year
    const [noBalanceRows] = await db.query(
      `SELECT e.employee_id, e.full_name
       FROM Employee e
       WHERE e.employment_status = 'active'
         AND NOT EXISTS (
           SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
         )
         AND NOT EXISTS (
           SELECT 1 FROM LeaveBalance lb WHERE lb.employee_id = e.employee_id AND lb.year = ?
         )
       ORDER BY e.employee_id ASC`,
      [parsedYear]
    );

    let noBalanceStatus = 'ok';
    if (noBalanceRows.length > 0) {
      noBalanceStatus = 'warn';
    }
    checks.push({
      key: 'no_leave_balance',
      label: 'Employees with no leave balance',
      status: noBalanceStatus,
      count: noBalanceRows.length,
      items: noBalanceRows.slice(0, 10).map((r) => r.full_name)
    });

    // 9. Inactive employees with rows in that month
    const [inactiveRows] = await db.query(
      `SELECT p.payroll_id, e.full_name
       FROM Payroll p
       JOIN Employee e ON p.employee_id = e.employee_id
       WHERE p.month = ? AND p.year = ?
         AND e.employment_status != 'active'
       ORDER BY p.payroll_id ASC`,
      [parsedMonth, parsedYear]
    );

    let inactiveStatus = 'ok';
    if (inactiveRows.length > 0) {
      inactiveStatus = 'warn';
    }
    checks.push({
      key: 'inactive_with_rows',
      label: 'Inactive employees with payroll rows',
      status: inactiveStatus,
      count: inactiveRows.length,
      items: inactiveRows.slice(0, 10).map((r) => r.full_name)
    });

    let okCount = 0;
    let warnCount = 0;
    let blockCount = 0;
    for (const c of checks) {
      if (c.status === 'ok') {
        okCount++;
      } else if (c.status === 'warn') {
        warnCount++;
      } else if (c.status === 'block') {
        blockCount++;
      }
    }

    let canRun = true;
    if (periodStatus === 'block') {
      canRun = false;
    }

    return res.status(200).json({
      success: true,
      data: {
        checks,
        can_run: canRun,
        summary: {
          ok: okCount,
          warn: warnCount,
          block: blockCount
        }
      }
    });
  } catch (error) {
    console.error('Error running preflight checks:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to run preflight checks',
      error: error.message
    });
  }
};

/**
 * GET /api/payroll/:id
 * Single payslip detail with salary structure, deductions, and lop_days.
 */
const getPayrollById = async (req, res) => {
  try {
    const payrollId = parseInt(req.params.id, 10);
    if (isNaN(payrollId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payroll ID: must be an integer'
      });
    }

    const { employee_id, role } = req.user;

    const [rows] = await db.query(
      `SELECT 
         p.payroll_id,
         p.employee_id,
         e.full_name AS employee_name,
         e.team_id,
         t.team_name,
         p.month,
         p.year,
         p.gross_pay,
         p.total_deductions,
         p.net_pay,
         p.status,
         p.payment_status,
         p.processed_by,
         u.email AS processed_by_email,
         p.processed_at
       FROM Payroll p
       JOIN Employee e ON p.employee_id = e.employee_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       LEFT JOIN User u ON p.processed_by = u.user_id
       WHERE p.payroll_id = ?`,
      [payrollId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Payroll record with ID ${payrollId} not found`
      });
    }

    const payrollRow = rows[0];

    // Scoping check
    if (role === 'employee' && payrollRow.employee_id !== employee_id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You can only view your own payslips'
      });
    }

    if (role === 'leader') {
      if (payrollRow.employee_id !== employee_id) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You can only view your own payslips'
        });
      }
    }

    // Salary structure effective for that month/year (STEP 2 rule)
    let salaryStructure = await getEffectiveSalaryStructure(db, payrollRow.employee_id, payrollRow.month, payrollRow.year);
    if (!salaryStructure) {
      const [fallbackRows] = await db.query(
        `SELECT salary_structure_id, employee_id, basic_pay, hra, da, other_allowances, effective_from
         FROM SalaryStructure
         WHERE employee_id = ?
         ORDER BY effective_from DESC, salary_structure_id DESC
         LIMIT 1`,
        [payrollRow.employee_id]
      );
      if (fallbackRows && fallbackRows.length > 0) {
        salaryStructure = fallbackRows[0];
      } else {
        salaryStructure = null;
      }
    }

    // Deductions list
    const [deductions] = await db.query(
      `SELECT deduction_id, type, amount
       FROM Deduction
       WHERE payroll_id = ?
       ORDER BY deduction_id ASC`,
      [payrollId]
    );

    // Derive lop_days from Attendance using shared helper
    const lop_days = await calculateLopDays(db, payrollRow.employee_id, payrollRow.month, payrollRow.year);

    return res.status(200).json({
      success: true,
      data: {
        ...payrollRow,
        lop_days,
        salary_structure: salaryStructure,
        deductions
      }
    });
  } catch (error) {
    console.error('Error fetching payroll detail:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch payroll detail',
      error: error.message
    });
  }
};

/**
 * POST /api/payroll/:id/recalculate
 * admin_manager ONLY.
 * Recalculates one payroll row that has an AnomalyFlag with status 'rejected'.
 */
const recalculatePayroll = async (req, res) => {
  let connection;
  try {
    const payrollId = parseInt(req.params.id, 10);
    if (isNaN(payrollId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payroll ID: must be an integer'
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    // SELECT Payroll joined to AnomalyFlag and User with FOR UPDATE
    const [rows] = await connection.query(
      `SELECT 
         p.payroll_id,
         p.employee_id,
         p.month,
         p.year,
         p.gross_pay,
         p.total_deductions,
         p.net_pay,
         p.status AS payroll_status,
         p.payment_status,
         af.flag_id,
         af.status AS flag_status,
         af.resolution_note,
         u.role AS user_role
       FROM Payroll p
       LEFT JOIN AnomalyFlag af ON p.payroll_id = af.payroll_id
       LEFT JOIN User u ON p.employee_id = u.employee_id
       WHERE p.payroll_id = ?
       FOR UPDATE`,
      [payrollId]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Payroll record not found'
      });
    }

    const p = rows[0];

    // Admin user protection
    if (p.user_role === 'admin_manager') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Cannot recalculate payroll for admin user'
      });
    }

    // 409 if Payroll is paid
    if (p.payroll_status === 'paid') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'Cannot recalculate payroll that is already marked as paid'
      });
    }

    // Allowed only when AnomalyFlag status is 'rejected'
    if (!p.flag_id || p.flag_status !== 'rejected') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'Only payrolls with a rejected anomaly can be recalculated'
      });
    }

    // 1. Salary structure via payrollMath picker (effective at end of payroll month)
    const salaryStruct = await getEffectiveSalaryStructure(connection, p.employee_id, p.month, p.year);
    if (!salaryStruct) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'No salary structure for this period'
      });
    }

    const newGrossPay = calculateGrossPay(salaryStruct);

    // 2. Delete deductions and re-create PF, Tax, Loss of pay
    await connection.query('DELETE FROM Deduction WHERE payroll_id = ?', [payrollId]);

    const pf = calculatePF(newGrossPay);
    const tax = calculateTax(newGrossPay);

    await connection.query(
      `INSERT INTO Deduction (payroll_id, type, amount) VALUES (?, 'PF', ?), (?, 'Tax', ?)`,
      [payrollId, pf, payrollId, tax]
    );

    const lop_days = await calculateLopDays(connection, p.employee_id, p.month, p.year);

    if (lop_days > 0) {
      const lop_amount = calculateLOP(newGrossPay, lop_days);
      await connection.query(
        `INSERT INTO Deduction (payroll_id, type, amount) VALUES (?, 'Loss of pay', ?)`,
        [payrollId, lop_amount]
      );
    }

    const [sumRows] = await connection.query(
      `SELECT COALESCE(SUM(amount), 0) AS total_ded FROM Deduction WHERE payroll_id = ?`,
      [payrollId]
    );

    const total_deductions = Number(sumRows[0].total_ded);
    const net_pay = calculateNetPay(newGrossPay, total_deductions);

    // 3. Update Payroll (keep payment_status 'held' and status unchanged)
    await connection.query(
      `UPDATE Payroll SET gross_pay = ?, total_deductions = ?, net_pay = ? WHERE payroll_id = ?`,
      [newGrossPay, total_deductions, net_pay, payrollId]
    );

    // 4. New deviation from earlier up-to-3 non-rejected payrolls
    const [priorRows] = await connection.query(
      `SELECT p.payroll_id, p.year, p.month, p.gross_pay
       FROM Payroll p
       LEFT JOIN AnomalyFlag af ON p.payroll_id = af.payroll_id
       WHERE p.employee_id = ?
         AND ((p.year < ?) OR (p.year = ? AND p.month < ?))
         AND (af.status IS NULL OR af.status != 'rejected')
       ORDER BY p.year DESC, p.month DESC
       LIMIT 3`,
      [p.employee_id, p.year, p.year, p.month]
    );

    let newDeviation = null;
    if (priorRows.length >= 2) {
      let sumGross = 0;
      for (const r of priorRows) {
        sumGross += parseFloat(r.gross_pay) || 0;
      }
      const historicalAvg = sumGross / priorRows.length;
      if (historicalAvg > 0) {
        newDeviation = Math.round((((newGrossPay - historicalAvg) / historicalAvg) * 100) * 100) / 100;
      }
    }

    // 5. Reset flag: status 'pending', deviation_percent = new value, reviewed fields NULL
    await connection.query(
      `UPDATE AnomalyFlag
       SET status = 'pending',
           deviation_percent = ?,
           reviewed_by = NULL,
           reviewed_at = NULL,
           resolution_note = NULL
       WHERE flag_id = ?`,
      [newDeviation, p.flag_id]
    );

    // 6. Write EmployeeAudit row (truncated to 255)
    let oldNoteDisplay = 'none';
    if (p.resolution_note) {
      oldNoteDisplay = p.resolution_note;
    }
    const auditOldVal = `rejected: ${oldNoteDisplay} | gross ${p.gross_pay}`.substring(0, 255);
    const auditNewVal = `pending | gross ${newGrossPay}`.substring(0, 255);

    await connection.query(
      `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
       VALUES (?, ?, 'payroll_recalculation', ?, ?, NOW())`,
      [p.employee_id, req.user.user_id, auditOldVal, auditNewVal]
    );

    await connection.commit();

    const [updatedPayroll] = await db.query(
      `SELECT * FROM Payroll WHERE payroll_id = ?`,
      [payrollId]
    );
    const [updatedFlag] = await db.query(
      `SELECT * FROM AnomalyFlag WHERE flag_id = ?`,
      [p.flag_id]
    );

    return res.status(200).json({
      success: true,
      message: 'Payroll and anomaly flag recalculated successfully',
      data: {
        payroll: updatedPayroll[0],
        anomaly: updatedFlag[0]
      }
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackErr) {
        console.error('Rollback error:', rollbackErr);
      }
    }
    console.error('Error recalculating payroll:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to recalculate payroll',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

module.exports = {
  getPayrollRecords,
  getPayrollOverview,
  runPayroll,
  markPayrollPaidById,
  markPayrollPaidBulk,
  getPreflight,
  getPayrollById,
  recalculatePayroll
};
