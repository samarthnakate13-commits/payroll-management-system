const db = require('../config/db');

/**
 * GET /api/admin/summary
 * Role-scoped: admin_manager
 * Returns company-wide Admin metrics using CURDATE():
 * - employees: { total, active, inactive, on_leave }
 * - attention: { pending_leave_leader_hr, pending_leave_total, pending_corrections, open_escalated_chats, pending_anomalies, held_payments, employees_without_salary }
 * - payroll_due: { month, year, exists, run_count }
 * - latest_payroll: { month, year, gross_total, net_total, employee_count }
 * - payroll_trend_6m: [{ year, month, gross_total, net_total, employee_count }]
 * - budget_vs_actual: [{ project_id, project_name, assigned_budget, used, used_percent, teams }]
 * - attendance_today: { present, absent, half_day, leave, logged_in }
 */
const getAdminSummary = async (req, res) => {
  try {
    // 1. Employees counts (excluding admin_manager)
    const [empRows] = await db.query(`
      SELECT 
        COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN e.employment_status = 'active' THEN 1 ELSE 0 END), 0) AS active,
        COALESCE(SUM(CASE WHEN e.employment_status = 'inactive' THEN 1 ELSE 0 END), 0) AS inactive,
        COALESCE(SUM(CASE WHEN e.employment_status = 'on-leave' THEN 1 ELSE 0 END), 0) AS on_leave
      FROM Employee e
      WHERE NOT EXISTS (
        SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
      )
    `);

    const employees = {
      total: parseInt(empRows[0]?.total, 10) || 0,
      active: parseInt(empRows[0]?.active, 10) || 0,
      inactive: parseInt(empRows[0]?.inactive, 10) || 0,
      on_leave: parseInt(empRows[0]?.on_leave, 10) || 0
    };

    // 2. Attention metrics
    const [attentionRows] = await db.query(`
      SELECT 
        (
          SELECT COUNT(*)
          FROM Leave_Request lr
          JOIN User u ON lr.employee_id = u.employee_id
          WHERE lr.status = 'pending' AND u.role IN ('leader', 'hr')
        ) AS pending_leave_leader_hr,
        (
          SELECT COUNT(*)
          FROM Leave_Request
          WHERE status = 'pending'
        ) AS pending_leave_total,
        (
          SELECT COUNT(*)
          FROM AttendanceCorrectionRequest
          WHERE status = 'pending'
        ) AS pending_corrections,
        (
          SELECT COUNT(*)
          FROM ChatQuery
          WHERE status = 'open' AND escalated = 1
        ) AS open_escalated_chats,
        (
          SELECT COUNT(*)
          FROM AnomalyFlag
          WHERE status = 'pending'
        ) AS pending_anomalies,
        (
          SELECT COUNT(*)
          FROM Payroll
          WHERE payment_status = 'held'
        ) AS held_payments,
        (
          SELECT COUNT(*)
          FROM Employee e
          WHERE e.employment_status = 'active'
            AND NOT EXISTS (
              SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
            )
            AND NOT EXISTS (
              SELECT 1 FROM SalaryStructure s
              WHERE s.employee_id = e.employee_id AND s.effective_from <= CURDATE()
            )
        ) AS employees_without_salary
    `);

    const attention = {
      pending_leave_leader_hr: parseInt(attentionRows[0]?.pending_leave_leader_hr, 10) || 0,
      pending_leave_total: parseInt(attentionRows[0]?.pending_leave_total, 10) || 0,
      pending_corrections: parseInt(attentionRows[0]?.pending_corrections, 10) || 0,
      open_escalated_chats: parseInt(attentionRows[0]?.open_escalated_chats, 10) || 0,
      pending_anomalies: parseInt(attentionRows[0]?.pending_anomalies, 10) || 0,
      held_payments: parseInt(attentionRows[0]?.held_payments, 10) || 0,
      employees_without_salary: parseInt(attentionRows[0]?.employees_without_salary, 10) || 0
    };

    // 3. Payroll due (previous calendar month)
    const [dueRows] = await db.query(`
      SELECT 
        MONTH(DATE_SUB(CURDATE(), INTERVAL 1 MONTH)) AS due_month,
        YEAR(DATE_SUB(CURDATE(), INTERVAL 1 MONTH)) AS due_year,
        COUNT(pr.payroll_id) AS run_count
      FROM (
        SELECT 
          MONTH(DATE_SUB(CURDATE(), INTERVAL 1 MONTH)) AS m,
          YEAR(DATE_SUB(CURDATE(), INTERVAL 1 MONTH)) AS y
      ) due
      LEFT JOIN Payroll pr ON pr.month = due.m AND pr.year = due.y
    `);

    const run_count = parseInt(dueRows[0]?.run_count, 10) || 0;
    const payroll_due = {
      month: parseInt(dueRows[0]?.due_month, 10) || 1,
      year: parseInt(dueRows[0]?.due_year, 10) || new Date().getFullYear(),
      exists: run_count > 0,
      run_count
    };

    // 4. Latest payroll (latest month not after current month, company-wide)
    const [latestRows] = await db.query(`
      SELECT 
        month, 
        year, 
        COALESCE(SUM(gross_pay), 0) AS gross_total, 
        COALESCE(SUM(net_pay), 0) AS net_total,
        COUNT(DISTINCT employee_id) AS employee_count
      FROM Payroll
      WHERE (year < YEAR(CURDATE())) OR (year = YEAR(CURDATE()) AND month <= MONTH(CURDATE()))
      GROUP BY year, month
      ORDER BY year DESC, month DESC
      LIMIT 1
    `);

    let latest_payroll = null;
    if (latestRows.length > 0) {
      latest_payroll = {
        month: parseInt(latestRows[0].month, 10),
        year: parseInt(latestRows[0].year, 10),
        gross_total: parseFloat(latestRows[0].gross_total) || 0,
        net_total: parseFloat(latestRows[0].net_total) || 0,
        employee_count: parseInt(latestRows[0].employee_count, 10) || 0
      };
    }

    // 5. Payroll trend last 6 months (ending at current month, ascending, status in processed, paid)
    const [trendRows] = await db.query(`
      SELECT 
        year, 
        month, 
        COALESCE(SUM(gross_pay), 0) AS gross_total, 
        COALESCE(SUM(net_pay), 0) AS net_total,
        COUNT(DISTINCT employee_id) AS employee_count
      FROM Payroll
      WHERE status IN ('processed', 'paid')
        AND (year < YEAR(CURDATE())) OR (year = YEAR(CURDATE()) AND month <= MONTH(CURDATE()))
      GROUP BY year, month
      ORDER BY year DESC, month DESC
      LIMIT 6
    `);

    const payroll_trend_6m = trendRows.map(r => ({
      year: parseInt(r.year, 10),
      month: parseInt(r.month, 10),
      gross_total: parseFloat(r.gross_total) || 0,
      net_total: parseFloat(r.net_total) || 0,
      employee_count: parseInt(r.employee_count, 10) || 0
    })).reverse();

    // 6. Budget vs actual per project (reused across summary and analytics)
    const budget_vs_actual = await getProjectBudgetVsActual(db);

    // 7. Attendance today (excluding admin_manager)
    const [attRows] = await db.query(`
      SELECT 
        COALESCE(SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END), 0) AS present,
        COALESCE(SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END), 0) AS absent,
        COALESCE(SUM(CASE WHEN a.status = 'half-day' THEN 1 ELSE 0 END), 0) AS half_day,
        COALESCE(SUM(CASE WHEN a.status = 'leave' THEN 1 ELSE 0 END), 0) AS \`leave\`,
        COALESCE(SUM(CASE WHEN a.status = 'logged_in' THEN 1 ELSE 0 END), 0) AS logged_in
      FROM Attendance a
      WHERE a.date = CURDATE()
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = a.employee_id AND u.role = 'admin_manager'
        )
    `);

    const attendance_today = {
      present: parseInt(attRows[0]?.present, 10) || 0,
      absent: parseInt(attRows[0]?.absent, 10) || 0,
      half_day: parseInt(attRows[0]?.half_day, 10) || 0,
      leave: parseInt(attRows[0]?.leave, 10) || 0,
      logged_in: parseInt(attRows[0]?.logged_in, 10) || 0
    };

    // 8. Awaiting payment: Payroll rows with status 'processed' AND payment_status 'released' (all months, held excluded, admin excluded)
    const [awaitingRows] = await db.query(`
      SELECT 
        COUNT(pr.payroll_id) AS count,
        COALESCE(SUM(pr.net_pay), 0) AS net_total
      FROM Payroll pr
      JOIN Employee e ON pr.employee_id = e.employee_id
      WHERE pr.status = 'processed'
        AND pr.payment_status = 'released'
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
        )
    `);

    const awaiting_payment = {
      count: parseInt(awaitingRows[0]?.count, 10) || 0,
      net_total: parseFloat(awaitingRows[0]?.net_total) || 0
    };

    // 9. Employees by department for active employees (admin excluded)
    const [deptRows] = await db.query(`
      SELECT 
        d.department_id,
        d.department_name,
        COUNT(e.employee_id) AS count
      FROM Department d
      LEFT JOIN Employee e ON e.department_id = d.department_id 
        AND e.employment_status = 'active'
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
        )
      GROUP BY d.department_id, d.department_name
      ORDER BY d.department_id
    `);

    const employees_by_department = [];
    for (const d of deptRows) {
      employees_by_department.push({
        department_id: parseInt(d.department_id, 10),
        department_name: d.department_name,
        count: parseInt(d.count, 10) || 0
      });
    }

    const [noDeptRows] = await db.query(`
      SELECT COUNT(*) AS no_dept_count
      FROM Employee e
      WHERE e.department_id IS NULL
        AND e.employment_status = 'active'
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
        )
    `);

    const noDeptCount = parseInt(noDeptRows[0]?.no_dept_count, 10) || 0;
    if (noDeptCount > 0) {
      employees_by_department.push({
        department_id: null,
        department_name: 'No department',
        count: noDeptCount
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        employees,
        attention,
        payroll_due,
        latest_payroll,
        payroll_trend_6m,
        budget_vs_actual,
        attendance_today,
        awaiting_payment,
        employees_by_department
      }
    });
  } catch (error) {
    console.error('Error fetching admin summary:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch admin summary',
      error: error.message
    });
  }
};

/**
 * GET /api/admin/approvals
 * Role-scoped: admin_manager
 * Returns pending items whose REQUESTER role is 'leader' or 'hr'.
 * Merges Leave_Request and AttendanceCorrectionRequest.
 */
const getAdminApprovals = async (req, res) => {
  try {
    // 1. Pending leave requests from leader or hr
    const [leaveRows] = await db.query(`
      SELECT 
        lr.leave_id AS request_id,
        lr.employee_id,
        e.full_name AS requester_name,
        u.role AS requester_role,
        t.team_name,
        lr.leave_type,
        lr.start_date,
        lr.end_date,
        lr.day_type,
        lr.reason,
        lr.created_at,
        DATEDIFF(NOW(), lr.created_at) AS days_waiting
      FROM Leave_Request lr
      JOIN Employee e ON lr.employee_id = e.employee_id
      JOIN User u ON e.employee_id = u.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      WHERE lr.status = 'pending'
        AND u.role IN ('leader', 'hr')
    `);

    // 2. Pending attendance correction requests from leader or hr
    const [corrRows] = await db.query(`
      SELECT 
        cr.request_id,
        cr.employee_id,
        e.full_name AS requester_name,
        u.role AS requester_role,
        t.team_name,
        cr.date,
        cr.requested_status,
        cr.reason,
        cr.created_at,
        DATEDIFF(NOW(), cr.created_at) AS days_waiting
      FROM AttendanceCorrectionRequest cr
      JOIN Employee e ON cr.employee_id = e.employee_id
      JOIN User u ON e.employee_id = u.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      WHERE cr.status = 'pending'
        AND u.role IN ('leader', 'hr')
    `);

    // 3. Pending attendance records with status 'logged_in' from leader or hr
    const [attRows] = await db.query(`
      SELECT 
        a.attendance_id,
        a.employee_id,
        e.full_name AS requester_name,
        u.role AS requester_role,
        t.team_name,
        a.date,
        a.logged_in_at,
        a.checked_out_at,
        DATEDIFF(NOW(), a.date) AS days_waiting
      FROM Attendance a
      JOIN Employee e ON a.employee_id = e.employee_id
      JOIN User u ON e.employee_id = u.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      WHERE a.status = 'logged_in'
        AND u.role IN ('leader', 'hr')
    `);

    const merged = [];

    // Process leaves
    for (const row of leaveRows) {
      let startDateStr = row.start_date;
      if (startDateStr instanceof Date) {
        startDateStr = startDateStr.toISOString().split('T')[0];
      }
      let endDateStr = row.end_date;
      if (endDateStr instanceof Date) {
        endDateStr = endDateStr.toISOString().split('T')[0];
      }

      const detail = `${row.leave_type} leave, ${startDateStr} to ${endDateStr}, ${row.day_type}`;

      let teamName = 'No team';
      if (row.team_name) {
        teamName = row.team_name;
      }

      let submitted_at = null;
      let days_waiting = null;
      if (row.created_at !== null && row.created_at !== undefined) {
        if (row.created_at instanceof Date) {
          submitted_at = row.created_at.toISOString();
        } else {
          submitted_at = new Date(row.created_at).toISOString();
        }
        if (row.days_waiting !== null && row.days_waiting !== undefined) {
          days_waiting = parseInt(row.days_waiting, 10);
        }
      }

      merged.push({
        key: 'leave-' + row.request_id,
        type: 'leave',
        request_id: row.request_id,
        employee_id: row.employee_id,
        requester_name: row.requester_name,
        requester_role: row.requester_role,
        team_name: teamName,
        detail: detail,
        reason: row.reason,
        submitted_at: submitted_at,
        days_waiting: days_waiting
      });
    }

    // Process corrections
    for (const row of corrRows) {
      let dateStr = row.date;
      if (dateStr instanceof Date) {
        dateStr = dateStr.toISOString().split('T')[0];
      }

      const detail = `Mark ${dateStr} as ${row.requested_status}`;

      let teamName = 'No team';
      if (row.team_name) {
        teamName = row.team_name;
      }

      let submitted_at = null;
      let days_waiting = null;
      if (row.created_at !== null && row.created_at !== undefined) {
        if (row.created_at instanceof Date) {
          submitted_at = row.created_at.toISOString();
        } else {
          submitted_at = new Date(row.created_at).toISOString();
        }
        if (row.days_waiting !== null && row.days_waiting !== undefined) {
          days_waiting = parseInt(row.days_waiting, 10);
        }
      }

      merged.push({
        key: 'correction-' + row.request_id,
        type: 'correction',
        request_id: row.request_id,
        employee_id: row.employee_id,
        requester_name: row.requester_name,
        requester_role: row.requester_role,
        team_name: teamName,
        detail: detail,
        reason: row.reason,
        submitted_at: submitted_at,
        days_waiting: days_waiting
      });
    }

    // Process attendance
    for (const row of attRows) {
      let dateStr = row.date;
      if (dateStr instanceof Date) {
        dateStr = dateStr.toISOString().split('T')[0];
      } else if (dateStr) {
        dateStr = String(dateStr).slice(0, 10);
      }

      let detail = `Attendance login on ${dateStr}`;
      if (row.logged_in_at) {
        let loggedDate = row.logged_in_at;
        if (!(loggedDate instanceof Date)) {
          loggedDate = new Date(row.logged_in_at);
        }
        const timePart = loggedDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
        detail = `Logged in at ${timePart} on ${dateStr}`;
      }

      let teamName = 'No team';
      if (row.team_name) {
        teamName = row.team_name;
      }

      let submitted_at = null;
      let days_waiting = null;
      if (row.logged_in_at !== null && row.logged_in_at !== undefined) {
        if (row.logged_in_at instanceof Date) {
          submitted_at = row.logged_in_at.toISOString();
        } else {
          submitted_at = new Date(row.logged_in_at).toISOString();
        }
      }
      if (row.days_waiting !== null && row.days_waiting !== undefined) {
        days_waiting = parseInt(row.days_waiting, 10);
      }

      let loggedInAtStr = null;
      if (row.logged_in_at !== null && row.logged_in_at !== undefined) {
        if (row.logged_in_at instanceof Date) {
          loggedInAtStr = row.logged_in_at.toISOString();
        } else {
          loggedInAtStr = new Date(row.logged_in_at).toISOString();
        }
      }

      let checkedOutAtStr = null;
      if (row.checked_out_at !== null && row.checked_out_at !== undefined) {
        if (row.checked_out_at instanceof Date) {
          checkedOutAtStr = row.checked_out_at.toISOString();
        } else {
          checkedOutAtStr = new Date(row.checked_out_at).toISOString();
        }
      }

      merged.push({
        key: 'attendance-' + row.attendance_id,
        type: 'attendance',
        request_id: row.attendance_id,
        attendance_id: row.attendance_id,
        employee_id: row.employee_id,
        requester_name: row.requester_name,
        requester_role: row.requester_role,
        team_name: teamName,
        date: dateStr,
        logged_in_at: loggedInAtStr,
        checked_out_at: checkedOutAtStr,
        detail: detail,
        reason: 'Pending attendance confirmation',
        submitted_at: submitted_at,
        days_waiting: days_waiting
      });
    }

    // Sort by days_waiting DESC (nulls placed last)
    merged.sort((a, b) => {
      const aNull = (a.days_waiting === null || a.days_waiting === undefined);
      const bNull = (b.days_waiting === null || b.days_waiting === undefined);

      if (aNull && bNull) {
        return 0;
      } else if (aNull) {
        return 1;
      } else if (bNull) {
        return -1;
      } else if (b.days_waiting > a.days_waiting) {
        return 1;
      } else if (b.days_waiting < a.days_waiting) {
        return -1;
      } else {
        return 0;
      }
    });

    return res.status(200).json({
      success: true,
      count: merged.length,
      data: merged
    });
  } catch (error) {
    console.error('Error fetching admin approvals:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch admin approvals',
      error: error.message
    });
  }
};

/**
 * GET /api/admin/attendance-approvals
 * Role-scoped: admin_manager
 * Attendance rows with status 'logged_in' whose employee's User.role is 'leader' or 'hr'.
 */
const getAdminAttendanceApprovals = async (req, res) => {
  try {
    const [attRows] = await db.query(`
      SELECT 
        a.attendance_id,
        a.employee_id,
        e.full_name AS requester_name,
        u.role AS requester_role,
        t.team_name,
        a.date,
        a.logged_in_at,
        a.checked_out_at,
        DATEDIFF(NOW(), a.date) AS days_waiting
      FROM Attendance a
      JOIN Employee e ON a.employee_id = e.employee_id
      JOIN User u ON e.employee_id = u.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      WHERE a.status = 'logged_in'
        AND u.role IN ('leader', 'hr')
      ORDER BY a.date ASC, a.attendance_id ASC
    `);

    const result = [];
    for (const row of attRows) {
      let dateStr = row.date;
      if (dateStr instanceof Date) {
        dateStr = dateStr.toISOString().split('T')[0];
      } else if (dateStr) {
        dateStr = String(dateStr).slice(0, 10);
      }

      let detail = `Attendance login on ${dateStr}`;
      if (row.logged_in_at) {
        let loggedDate = row.logged_in_at;
        if (!(loggedDate instanceof Date)) {
          loggedDate = new Date(row.logged_in_at);
        }
        const timePart = loggedDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
        detail = `Logged in at ${timePart} on ${dateStr}`;
      }

      let teamName = 'No team';
      if (row.team_name) {
        teamName = row.team_name;
      }

      let days_waiting = 0;
      if (row.days_waiting !== null && row.days_waiting !== undefined) {
        days_waiting = parseInt(row.days_waiting, 10);
      }

      let loggedInAtStr = null;
      if (row.logged_in_at !== null && row.logged_in_at !== undefined) {
        if (row.logged_in_at instanceof Date) {
          loggedInAtStr = row.logged_in_at.toISOString();
        } else {
          loggedInAtStr = new Date(row.logged_in_at).toISOString();
        }
      }

      let checkedOutAtStr = null;
      if (row.checked_out_at !== null && row.checked_out_at !== undefined) {
        if (row.checked_out_at instanceof Date) {
          checkedOutAtStr = row.checked_out_at.toISOString();
        } else {
          checkedOutAtStr = new Date(row.checked_out_at).toISOString();
        }
      }

      result.push({
        key: 'attendance-' + row.attendance_id,
        type: 'attendance',
        attendance_id: row.attendance_id,
        employee_id: row.employee_id,
        requester_name: row.requester_name,
        requester_role: row.requester_role,
        team_name: teamName,
        date: dateStr,
        logged_in_at: loggedInAtStr,
        checked_out_at: checkedOutAtStr,
        detail: detail,
        days_waiting: days_waiting
      });
    }

    return res.status(200).json({
      success: true,
      count: result.length,
      data: result
    });
  } catch (error) {
    console.error('Error fetching admin attendance approvals:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch admin attendance approvals',
      error: error.message
    });
  }
};

/**
 * PATCH /api/admin/attendance-approvals/:attendance_id
 * Status: present | half-day | absent
 * Transaction, SELECT ... FOR UPDATE on Attendance row.
 * 400 if status invalid, 404 if missing, 409 if row is no longer 'logged_in',
 * 403 if row belongs to anyone other than leader/hr, nobody confirms own record.
 * Sets status, marked_by (admin user_id), marked_at = NOW().
 * INSERT AttendanceAudit (attendance_id, old_status 'logged_in', new_status, changed_by, reason 'Confirmed by Admin').
 */
const reviewAdminAttendanceApproval = async (req, res) => {
  let connection;
  try {
    const { attendance_id } = req.params;
    const { status } = req.body || {};
    const adminUserId = req.user.user_id;
    const adminEmpId = req.user.employee_id;

    const parsedAttId = parseInt(attendance_id, 10);
    if (isNaN(parsedAttId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid attendance_id: must be an integer'
      });
    }

    const allowedStatuses = ['present', 'half-day', 'absent'];
    if (!status || typeof status !== 'string' || !allowedStatuses.includes(status.trim().toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: "Invalid status: must be one of 'present', 'half-day', 'absent'"
      });
    }
    const cleanStatus = status.trim().toLowerCase();

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [attRows] = await connection.query(
      `SELECT a.attendance_id, a.employee_id, a.date, a.status, a.logged_in_at, a.checked_out_at,
              u.role AS requester_role, u.user_id AS requester_user_id
       FROM Attendance a
       JOIN Employee e ON a.employee_id = e.employee_id
       LEFT JOIN User u ON e.employee_id = u.employee_id
       WHERE a.attendance_id = ?
       FOR UPDATE`,
      [parsedAttId]
    );

    if (attRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `Attendance record with ID ${parsedAttId} not found`
      });
    }

    const attRow = attRows[0];

    // Nobody confirms own record
    if (attRow.employee_id === adminEmpId || attRow.requester_user_id === adminUserId) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You cannot confirm your own attendance record'
      });
    }

    // 403 if the row belongs to anyone other than a leader/hr
    if (attRow.requester_role !== 'leader' && attRow.requester_role !== 'hr') {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Admin attendance approvals are restricted to leader and HR attendance records'
      });
    }

    // 409 if row is no longer 'logged_in'
    if (attRow.status !== 'logged_in') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: `Conflict: Attendance record is already '${attRow.status}'`
      });
    }

    // Set status, marked_by (admin user_id), marked_at = NOW()
    await connection.query(
      `UPDATE Attendance
       SET status = ?, marked_by = ?, marked_at = NOW()
       WHERE attendance_id = ?`,
      [cleanStatus, adminUserId, parsedAttId]
    );

    // INSERT AttendanceAudit (attendance_id, old_status 'logged_in', new_status, changed_by, reason 'Confirmed by Admin')
    await connection.query(
      `INSERT INTO AttendanceAudit (attendance_id, old_status, new_status, changed_by, changed_at, reason)
       VALUES (?, 'logged_in', ?, ?, NOW(), 'Confirmed by Admin')`,
      [parsedAttId, cleanStatus, adminUserId]
    );

    await connection.commit();

    // Fetch updated record
    const [updatedRows] = await db.query(
      `SELECT a.attendance_id, a.employee_id, e.full_name AS requester_name, u.role AS requester_role,
              a.date, a.status, a.logged_in_at, a.checked_out_at, a.marked_by, a.marked_at
       FROM Attendance a
       JOIN Employee e ON a.employee_id = e.employee_id
       LEFT JOIN User u ON e.employee_id = u.employee_id
       WHERE a.attendance_id = ?`,
      [parsedAttId]
    );

    return res.status(200).json({
      success: true,
      message: `Attendance confirmed as ${cleanStatus}`,
      data: updatedRows[0]
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error reviewing admin attendance approval:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to review attendance approval',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * Reusable project budget vs actual query helper.
 * Reused between getAdminSummary and getAnalytics.
 */
async function getProjectBudgetVsActual(connection) {
  const [projectRows] = await connection.query(`
    SELECT 
      p.project_id,
      p.project_name,
      p.assigned_budget,
      (SELECT COUNT(*) FROM Team t WHERE t.project_id = p.project_id) AS teams,
      (
        SELECT COALESCE(SUM(pr.gross_pay), 0)
        FROM Payroll pr
        JOIN Employee e ON pr.employee_id = e.employee_id
        JOIN Team t ON e.team_id = t.team_id
        WHERE t.project_id = p.project_id
          AND pr.status IN ('processed', 'paid')
          AND (pr.year < YEAR(CURDATE()) OR (pr.year = YEAR(CURDATE()) AND pr.month <= MONTH(CURDATE())))
      ) AS used
    FROM Projects p
    ORDER BY p.project_id ASC
  `);

  const results = [];
  let i = 0;
  while (i < projectRows.length) {
    const p = projectRows[i];
    const assigned_budget = parseFloat(p.assigned_budget) || 0;
    const used = parseFloat(p.used) || 0;
    let used_percent = 0;
    if (assigned_budget > 0) {
      used_percent = Math.round((used / assigned_budget) * 100);
    }
    results.push({
      project_id: parseInt(p.project_id, 10),
      project_name: p.project_name,
      assigned_budget: assigned_budget,
      used: used,
      used_percent: used_percent,
      teams: parseInt(p.teams, 10) || 0
    });
    i += 1;
  }
  return results;
}

module.exports = {
  getAdminSummary,
  getAdminApprovals,
  getProjectBudgetVsActual,
  getAdminAttendanceApprovals,
  reviewAdminAttendanceApproval
};

