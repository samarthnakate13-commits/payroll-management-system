const db = require('../config/db');

const ATTENDANCE_SELECT_FIELDS = `
  a.attendance_id,
  a.employee_id,
  e.full_name AS employee_name,
  e.team_id,
  t.team_name,
  a.date,
  a.status,
  a.logged_in_at,
  a.marked_by,
  e_marked.full_name AS marked_by_name,
  a.marked_at,
  a.checked_out_at,
  CASE 
    WHEN a.checked_out_at IS NOT NULL AND a.logged_in_at IS NOT NULL 
    THEN ROUND(GREATEST(0, TIMESTAMPDIFF(SECOND, a.logged_in_at, a.checked_out_at)) / 3600.0, 2) 
    ELSE NULL 
  END AS production_hours
`;

/**
 * GET /api/attendance
 * Role-scoped attendance list:
 * - admin_manager: sees ALL attendance records, company-wide
 * - hr: sees ALL attendance records, company-wide (read-only)
 * - leader: sees ONLY attendance records for employees on their own team_id
 * - employee: sees ONLY their own attendance records (self-scoped)
 *
 * Optional query filters:
 * - ?employee_id=X (admin/hr: filter any; leader: within own team or 403; employee: ignored, self only)
 * - ?date=YYYY-MM-DD
 * - ?month=X&year=Y
 */
const getAttendance = async (req, res) => {
  try {
    const { employee_id, role } = req.user;
    const { employee_id: filterEmpId, date, month, year, scope } = req.query;

    let query = `
      SELECT ${ATTENDANCE_SELECT_FIELDS}
      FROM Attendance a
      JOIN Employee e ON a.employee_id = e.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      LEFT JOIN User u_marked ON a.marked_by = u_marked.user_id
      LEFT JOIN Employee e_marked ON u_marked.employee_id = e_marked.employee_id
      WHERE 1=1
    `;
    const params = [];

    if (scope === 'mine') {
      query += ` AND a.employee_id = ?`;
      params.push(employee_id);
    } else {
      // Role-scoping and employee_id filter
      if (role === 'admin_manager' || role === 'hr') {
      if (filterEmpId !== undefined && filterEmpId !== '') {
        const parsedEmpId = parseInt(filterEmpId, 10);
        if (isNaN(parsedEmpId)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid employee_id parameter: must be an integer'
          });
        }
        query += ` AND a.employee_id = ?`;
        params.push(parsedEmpId);
      }
    } else if (role === 'leader') {
      // Look up leader's team_id from req.user.employee_id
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

      // If leader specifies ?employee_id=X, verify employee belongs to leader's team
      if (filterEmpId !== undefined && filterEmpId !== '') {
        const parsedEmpId = parseInt(filterEmpId, 10);
        if (isNaN(parsedEmpId)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid employee_id parameter: must be an integer'
          });
        }

        const [empRows] = await db.query(
          `SELECT team_id FROM Employee WHERE employee_id = ?`,
          [parsedEmpId]
        );

        if (empRows.length === 0 || empRows[0].team_id !== leaderTeamId) {
          return res.status(403).json({
            success: false,
            message: 'Forbidden: Access denied: Employee does not belong to your team'
          });
        }

        query += ` AND a.employee_id = ?`;
        params.push(parsedEmpId);
      }

      // Always scope to leader's team_id
      query += ` AND e.team_id = ?`;
      params.push(leaderTeamId);
    } else if (role === 'employee') {
      // Employee always sees ONLY their own attendance; any filterEmpId is ignored
      query += ` AND a.employee_id = ?`;
      params.push(employee_id);
    } else {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Role '${role}' is not authorized to view attendance`
      });
    }
  }

    // Optional date filter: ?date=YYYY-MM-DD
    if (date !== undefined && date !== '') {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(date) || isNaN(new Date(date).getTime())) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date parameter: must be in YYYY-MM-DD format'
        });
      }
      query += ` AND a.date = ?`;
      params.push(date);
    }

    // Optional month filter: ?month=X
    if (month !== undefined && month !== '') {
      const parsedMonth = parseInt(month, 10);
      if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
        return res.status(400).json({
          success: false,
          message: 'Invalid month parameter: must be an integer between 1 and 12'
        });
      }
      query += ` AND MONTH(a.date) = ?`;
      params.push(parsedMonth);
    }

    // Optional year filter: ?year=Y
    if (year !== undefined && year !== '') {
      const parsedYear = parseInt(year, 10);
      if (isNaN(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
        return res.status(400).json({
          success: false,
          message: 'Invalid year parameter: must be a valid 4-digit year'
        });
      }
      query += ` AND YEAR(a.date) = ?`;
      params.push(parsedYear);
    }

    query += ` ORDER BY a.date DESC, a.attendance_id ASC`;

    const [rows] = await db.query(query, params);

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error('Error fetching attendance records:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch attendance records',
      error: error.message
    });
  }
};

/**
 * POST /api/attendance/login
 * Employee self-service login:
 * - employee role only (route guarded by checkRole(['employee']))
 * - no request body; ignore any body
 * - target is always req.user.employee_id
 * - date is always DB CURDATE()
 * - INSERT (employee_id, date, status, logged_in_at) VALUES (?, CURDATE(), 'logged_in', NOW())
 * - marked_by stays NULL
 * - if a row already exists for today, return 409 with message "Attendance already recorded for today" and existing status
 * - 201 returns the full record
 */
const loginAttendance = async (req, res) => {
  try {
    const { employee_id } = req.user;

    // Check if attendance row already exists for today
    const [existing] = await db.query(
      `SELECT attendance_id, status FROM Attendance WHERE employee_id = ? AND date = CURDATE()`,
      [employee_id]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Attendance already recorded for today',
        status: existing[0].status
      });
    }

    // Insert new attendance login record
    const [insertResult] = await db.query(
      `INSERT INTO Attendance (employee_id, date, status, logged_in_at) VALUES (?, CURDATE(), 'logged_in', NOW())`,
      [employee_id]
    );

    // Fetch full created record with joined details
    const [createdRows] = await db.query(
      `SELECT ${ATTENDANCE_SELECT_FIELDS}
       FROM Attendance a
       JOIN Employee e ON a.employee_id = e.employee_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       LEFT JOIN User u_marked ON a.marked_by = u_marked.user_id
       LEFT JOIN Employee e_marked ON u_marked.employee_id = e_marked.employee_id
       WHERE a.attendance_id = ?`,
      [insertResult.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Attendance logged in successfully',
      data: createdRows[0]
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY' || error.errno === 1062) {
      const [existing] = await db.query(
        `SELECT attendance_id, status FROM Attendance WHERE employee_id = ? AND date = CURDATE()`,
        [req.user.employee_id]
      );
      return res.status(409).json({
        success: false,
        message: 'Attendance already recorded for today',
        status: existing.length > 0 ? existing[0].status : undefined
      });
    }
    console.error('Error in loginAttendance:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to record attendance login',
      error: error.message
    });
  }
};

/**
 * PATCH /api/attendance/checkout
 * Employee check-out:
 * - employee role only
 * - no body
 * - Sets checked_out_at = NOW() on today's row (CURDATE)
 * - 409 if no row today
 * - 409 if already checked out
 * - 409 if status is absent or leave
 */
const checkoutAttendance = async (req, res) => {
  try {
    const { employee_id } = req.user;

    const [existing] = await db.query(
      `SELECT attendance_id, status, logged_in_at, checked_out_at, date 
       FROM Attendance 
       WHERE employee_id = ? AND date = CURDATE()`,
      [employee_id]
    );

    let targetRow = null;

    if (existing.length > 0) {
      targetRow = existing[0];
    } else {
      // Midnight edge case: check most recent row of yesterday that has logged_in_at set and checked_out_at NULL
      const [yesterdayRows] = await db.query(
        `SELECT attendance_id, status, logged_in_at, checked_out_at, date 
         FROM Attendance 
         WHERE employee_id = ? 
           AND date = DATE_SUB(CURDATE(), INTERVAL 1 DAY) 
           AND logged_in_at IS NOT NULL 
           AND checked_out_at IS NULL
         ORDER BY attendance_id DESC 
         LIMIT 1`,
        [employee_id]
      );

      if (yesterdayRows.length > 0) {
        targetRow = yesterdayRows[0];
      } else {
        return res.status(400).json({
          success: false,
          message: 'No active attendance record found for today or yesterday to check out'
        });
      }
    }

    if (targetRow.checked_out_at !== null) {
      return res.status(409).json({
        success: false,
        message: 'Attendance already checked out for today',
        checked_out_at: targetRow.checked_out_at
      });
    }

    if (targetRow.status === 'absent' || targetRow.status === 'leave') {
      return res.status(409).json({
        success: false,
        message: `Cannot check out: status is ${targetRow.status}`
      });
    }

    await db.query(
      `UPDATE Attendance SET checked_out_at = NOW() WHERE attendance_id = ?`,
      [targetRow.attendance_id]
    );

    const [updatedRows] = await db.query(
      `SELECT ${ATTENDANCE_SELECT_FIELDS}
       FROM Attendance a
       JOIN Employee e ON a.employee_id = e.employee_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       LEFT JOIN User u_marked ON a.marked_by = u_marked.user_id
       LEFT JOIN Employee e_marked ON u_marked.employee_id = e_marked.employee_id
       WHERE a.attendance_id = ?`,
      [targetRow.attendance_id]
    );

    return res.status(200).json({
      success: true,
      message: 'Attendance checked out successfully',
      data: updatedRows[0]
    });
  } catch (error) {
    console.error('Error in checkoutAttendance:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to record attendance checkout',
      error: error.message
    });
  }
};


/**
 * GET /api/attendance/today
 * Employee today's attendance:
 * - employee role only
 * - Returns today's row for req.user.employee_id (CURDATE()), same fields as ATTENDANCE_SELECT_FIELDS
 * - If none, return 200 { success: true, data: { status: 'not_logged_in', date: <today> } }
 */
const getTodayAttendance = async (req, res) => {
  try {
    const { employee_id } = req.user;

    const [rows] = await db.query(
      `SELECT ${ATTENDANCE_SELECT_FIELDS}
       FROM Attendance a
       JOIN Employee e ON a.employee_id = e.employee_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       LEFT JOIN User u_marked ON a.marked_by = u_marked.user_id
       LEFT JOIN Employee e_marked ON u_marked.employee_id = e_marked.employee_id
       WHERE a.employee_id = ? AND a.date = CURDATE()`,
      [employee_id]
    );

    if (rows.length > 0) {
      return res.status(200).json({
        success: true,
        data: rows[0]
      });
    }

    const [dateRows] = await db.query('SELECT CURDATE() AS today');
    const today = dateRows[0].today;

    return res.status(200).json({
      success: true,
      data: {
        status: 'not_logged_in',
        date: today
      }
    });
  } catch (error) {
    console.error('Error fetching today attendance:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch today attendance',
      error: error.message
    });
  }
};

/**
 * GET /api/attendance/roster
 * Leader attendance roster:
 * - leader role only
 * - Leader's team_id from Employee row. 403 if none.
 * - Returns every employee on that team whose User.role = 'employee', excluding the leader.
 * - Fields: employee_id, full_name, status (today's Attendance.status or 'not_logged_in'),
 *   logged_in_at, marked_by, marked_at, on_approved_leave (true if approved Leave_Request covers CURDATE(), else false)
 * - Order by full_name ASC
 */
const getRosterAttendance = async (req, res) => {
  try {
    const { employee_id } = req.user;
    const { date } = req.query;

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

    let targetDateParam = null;
    if (date !== undefined && date !== '') {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(date)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date parameter: must be in YYYY-MM-DD format'
        });
      }

      const parsedDate = new Date(date + 'T00:00:00Z');
      if (isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date parameter: not a valid calendar date'
        });
      }

      // Check future date against DB CURDATE()
      const [curdateRows] = await db.query(
        'SELECT (? > CURDATE()) AS is_future',
        [date]
      );
      if (curdateRows[0].is_future) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date parameter: future dates are not allowed'
        });
      }

      targetDateParam = date;
    }

    const targetDateSql = targetDateParam ? '?' : 'CURDATE()';

    const query = `
      SELECT 
        e.employee_id,
        e.full_name,
        COALESCE(a.status, 'not_logged_in') AS status,
        a.logged_in_at,
        a.marked_by,
        e_marked.full_name AS marked_by_name,
        a.marked_at,
        a.checked_out_at,
        CASE 
          WHEN a.checked_out_at IS NOT NULL AND a.logged_in_at IS NOT NULL 
          THEN ROUND(GREATEST(0, TIMESTAMPDIFF(SECOND, a.logged_in_at, a.checked_out_at)) / 3600.0, 2) 
          ELSE NULL 
        END AS production_hours,
        EXISTS(
          SELECT 1 FROM Leave_Request lr 
          WHERE lr.employee_id = e.employee_id 
            AND lr.status = 'approved' 
            AND ${targetDateSql} BETWEEN lr.start_date AND lr.end_date
        ) AS on_approved_leave
      FROM Employee e
      JOIN User u ON e.employee_id = u.employee_id
      LEFT JOIN Attendance a ON e.employee_id = a.employee_id AND a.date = ${targetDateSql}
      LEFT JOIN User u_marked ON a.marked_by = u_marked.user_id
      LEFT JOIN Employee e_marked ON u_marked.employee_id = e_marked.employee_id
      WHERE e.team_id = ? 
        AND u.role = 'employee' 
        AND e.employee_id != ?
      ORDER BY e.full_name ASC
    `;

    const queryParams = targetDateParam
      ? [targetDateParam, targetDateParam, leaderTeamId, employee_id]
      : [leaderTeamId, employee_id];

    const [rows] = await db.query(query, queryParams);

    const formattedRows = rows.map(r => ({
      ...r,
      on_approved_leave: Boolean(r.on_approved_leave)
    }));

    return res.status(200).json({
      success: true,
      count: formattedRows.length,
      data: formattedRows
    });
  } catch (error) {
    console.error('Error fetching attendance roster:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch attendance roster',
      error: error.message
    });
  }
};

/**
 * PATCH /api/attendance/mark
 * Leader marks team member attendance:
 * - leader role only
 * - Body: { employee_id, status }
 * - status must be one of 'present', 'absent', 'half-day', 'leave'. 'logged_in' or anything else gives 400.
 * - Missing or non-integer employee_id gives 400.
 * - Date is always CURDATE(). Never accept a client date.
 * - Target employee must be on leader's team, have role 'employee', and not be the leader. Otherwise 403.
 * - If today's row exists with status 'logged_in': UPDATE status, marked_by = req.user.user_id, marked_at = NOW()
 *   WHERE attendance_id = ? AND status = 'logged_in'. Keep logged_in_at.
 * - If today's row exists with any other status: 409 "Attendance already marked for today. Contact HR to correct it."
 * - If no row exists: INSERT with logged_in_at NULL, marked_by, marked_at.
 *   If race causes ER_DUP_ENTRY, re-read and apply the two rules above.
 * - Returns 200 with the full record.
 */
const markAttendance = async (req, res) => {
  let connection;
  try {
    const { employee_id: leaderEmpId, user_id: leaderUserId } = req.user;
    const { employee_id: bodyEmpId, status } = req.body || {};

    // 1. Missing or non-integer employee_id gives 400
    if (
      bodyEmpId === undefined ||
      bodyEmpId === null ||
      bodyEmpId === '' ||
      typeof bodyEmpId === 'boolean' ||
      !Number.isInteger(Number(bodyEmpId))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing employee_id: must be an integer'
      });
    }
    const targetEmpId = parseInt(bodyEmpId, 10);

    // 2. Status validation: must be present, absent, half-day, leave. 'logged_in' gives 400.
    const allowedStatuses = ['present', 'absent', 'half-day', 'leave'];
    if (!status || typeof status !== 'string' || !allowedStatuses.includes(status.trim().toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: "Invalid status: must be one of 'present', 'absent', 'half-day', 'leave'"
      });
    }
    const cleanStatus = status.trim().toLowerCase();

    // 3. Target employee must not be the leader
    if (targetEmpId === leaderEmpId) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Leaders cannot mark their own attendance'
      });
    }

    // 4. Leader's team_id lookup
    const [leaderRows] = await db.query(
      `SELECT team_id FROM Employee WHERE employee_id = ?`,
      [leaderEmpId]
    );
    const leaderTeamId = leaderRows.length > 0 ? leaderRows[0].team_id : null;

    if (!leaderTeamId) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Leader has no assigned team'
      });
    }

    // 5. Target employee must be on leader's team and have role 'employee'
    const [empRows] = await db.query(
      `SELECT e.employee_id, e.team_id, u.role
       FROM Employee e
       JOIN User u ON e.employee_id = u.employee_id
       WHERE e.employee_id = ?`,
      [targetEmpId]
    );

    if (empRows.length === 0 || empRows[0].team_id !== leaderTeamId || empRows[0].role !== 'employee') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Target employee is not an employee on your team'
      });
    }

    // 6. Begin transaction to mark attendance
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [existingRows] = await connection.query(
      `SELECT attendance_id, status FROM Attendance WHERE employee_id = ? AND date = CURDATE() FOR UPDATE`,
      [targetEmpId]
    );

    let targetAttendanceId;

    if (existingRows.length > 0) {
      const existing = existingRows[0];
      if (existing.status === 'logged_in') {
        await connection.query(
          `UPDATE Attendance 
           SET status = ?, marked_by = ?, marked_at = NOW() 
           WHERE attendance_id = ?`,
          [cleanStatus, leaderUserId, existing.attendance_id]
        );
        targetAttendanceId = existing.attendance_id;

        // Write AttendanceAudit row
        await connection.query(
          `INSERT INTO AttendanceAudit (attendance_id, old_status, new_status, changed_by, reason)
           VALUES (?, ?, ?, ?, ?)`,
          [targetAttendanceId, existing.status, cleanStatus, leaderUserId, 'Attendance marked by team leader']
        );
      } else {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message: 'Attendance already marked for today. Contact HR to correct it.'
        });
      }
    } else {
      // No row exists: INSERT with logged_in_at NULL, marked_by, marked_at
      const [insertResult] = await connection.query(
        `INSERT INTO Attendance (employee_id, date, status, logged_in_at, marked_by, marked_at)
         VALUES (?, CURDATE(), ?, NULL, ?, NOW())`,
        [targetEmpId, cleanStatus, leaderUserId]
      );
      targetAttendanceId = insertResult.insertId;

      // Write AttendanceAudit row on first mark too
      await connection.query(
        `INSERT INTO AttendanceAudit (attendance_id, old_status, new_status, changed_by, reason)
         VALUES (?, NULL, ?, ?, ?)`,
        [targetAttendanceId, cleanStatus, leaderUserId, 'Initial mark by team leader']
      );
    }

    await connection.commit();

    // 7. Return 200 with full record
    const [fullRows] = await db.query(
      `SELECT ${ATTENDANCE_SELECT_FIELDS}
       FROM Attendance a
       JOIN Employee e ON a.employee_id = e.employee_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       LEFT JOIN User u_marked ON a.marked_by = u_marked.user_id
       LEFT JOIN Employee e_marked ON u_marked.employee_id = e_marked.employee_id
       WHERE a.attendance_id = ?`,
      [targetAttendanceId]
    );

    return res.status(200).json({
      success: true,
      message: 'Attendance marked successfully',
      data: fullRows[0]
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error in markAttendance:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to mark attendance',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};


/**
 * POST /api/attendance/corrections
 * Roles: employee, leader, hr (admin_manager gets 403)
 * Body: { date, requested_status, reason }
 */
const createCorrectionRequest = async (req, res) => {
  let connection;
  try {
    const { employee_id, role } = req.user;
    if (role === 'admin_manager') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: admin_manager cannot submit attendance correction requests'
      });
    }

    const { date, requested_status, reason } = req.body || {};

    if (!date || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format: must be YYYY-MM-DD'
      });
    }

    const dateParts = date.split('-');
    const dt = new Date(parseInt(dateParts[0], 10), parseInt(dateParts[1], 10) - 1, parseInt(dateParts[2], 10));
    const dayOfWeek = dt.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      return res.status(400).json({
        success: false,
        message: 'Cannot request correction for weekend dates'
      });
    }

    const validStatuses = ['present', 'half-day'];
    if (!requested_status || !validStatuses.includes(requested_status)) {
      return res.status(400).json({
        success: false,
        message: "requested_status must be either 'present' or 'half-day'"
      });
    }

    if (!reason || typeof reason !== 'string' || reason.trim().length === 0 || reason.trim().length > 255) {
      return res.status(400).json({
        success: false,
        message: 'reason is required and must be between 1 and 255 characters'
      });
    }

    // Rules: date is today or earlier AND inside the current month (else 400 "contact HR directly")
    const [dateCheck] = await db.query(`
      SELECT 
        (? <= CURDATE()) AS is_today_or_past,
        (YEAR(?) = YEAR(CURDATE()) AND MONTH(?) = MONTH(CURDATE())) AS is_current_month,
        (? > CURDATE()) AS is_future
    `, [date, date, date, date]);

    const rowCheck = dateCheck[0];
    if (rowCheck.is_future) {
      return res.status(400).json({
        success: false,
        message: 'Date cannot be in the future.'
      });
    }

    if (!rowCheck.is_today_or_past || !rowCheck.is_current_month) {
      return res.status(400).json({
        success: false,
        message: 'Date must be today or earlier and within the current month. For previous months, contact HR directly.'
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    // Check if a pending request already exists for this employee + date with FOR UPDATE
    const [pendingRows] = await connection.query(
      `SELECT request_id FROM AttendanceCorrectionRequest 
       WHERE employee_id = ? AND date = ? AND status = 'pending' 
       FOR UPDATE`,
      [employee_id, date]
    );

    if (pendingRows.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'A pending correction request already exists for this employee and date'
      });
    }

    // Check attendance row for employee + date
    const [attRows] = await connection.query(
      `SELECT attendance_id, status FROM Attendance WHERE employee_id = ? AND date = ?`,
      [employee_id, date]
    );

    // Check if an approved leave covers this date
    const [leaveRows] = await connection.query(
      `SELECT leave_id FROM Leave_Request 
       WHERE employee_id = ? AND status = 'approved' AND ? BETWEEN start_date AND end_date`,
      [employee_id, date]
    );

    if (leaveRows.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'This date is already covered by an approved leave request'
      });
    }

    let status_at_request = null;
    if (attRows.length > 0) {
      status_at_request = attRows[0].status;

      if (status_at_request === 'present') {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message: 'Attendance is already marked as present for this date'
        });
      }

      if (status_at_request === 'leave') {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message: 'Attendance is already marked as leave for this date'
        });
      }

      // Check if logged_in and date = CURDATE()
      const [todayCheck] = await connection.query(`SELECT (? = CURDATE()) AS is_today`, [date]);
      if (status_at_request === 'logged_in' && todayCheck[0].is_today) {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message: 'Attendance is currently logged in. Leader has not marked yet.'
        });
      }

      if (status_at_request === requested_status) {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message: 'Requested status equals the current attendance status'
        });
      }

      // Allowed when status is absent or half-day
      if (status_at_request !== 'absent' && status_at_request !== 'half-day') {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message: `Correction cannot be requested for attendance status '${status_at_request}'`
        });
      }
    }

    // Insert correction request
    const [insertResult] = await connection.query(
      `INSERT INTO AttendanceCorrectionRequest 
        (employee_id, date, requested_status, status_at_request, reason, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [employee_id, date, requested_status, status_at_request, reason.trim()]
    );

    const newRequestId = insertResult.insertId;
    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'Attendance correction request submitted successfully',
      data: {
        request_id: newRequestId,
        employee_id,
        date,
        requested_status,
        status_at_request,
        reason: reason.trim(),
        status: 'pending'
      }
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rbErr) {}
    }
    console.error('Error in createCorrectionRequest:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create correction request',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * GET /api/attendance/corrections/mine
 * Roles: employee, leader, hr
 * Own requests newest first with all fields plus decided_by_name
 */
const getMyCorrectionRequests = async (req, res) => {
  try {
    const { employee_id } = req.user;

    const [rows] = await db.query(
      `SELECT 
        cr.request_id,
        cr.employee_id,
        cr.date,
        cr.requested_status,
        cr.status_at_request,
        cr.reason,
        cr.status,
        cr.decided_by,
        e_decider.full_name AS decided_by_name,
        cr.decided_at,
        cr.decision_note,
        cr.created_at
       FROM AttendanceCorrectionRequest cr
       LEFT JOIN User u_decider ON cr.decided_by = u_decider.user_id
       LEFT JOIN Employee e_decider ON u_decider.employee_id = e_decider.employee_id
       WHERE cr.employee_id = ?
       ORDER BY cr.created_at DESC, cr.request_id DESC`,
      [employee_id]
    );

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error('Error in getMyCorrectionRequests:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch correction requests',
      error: error.message
    });
  }
};

/**
 * GET /api/attendance/corrections
 * Roles: hr, admin_manager
 * Optional ?status=
 * Fields: request_id, employee_id, employee_name, team_name, role, date, requested_status,
 * status_at_request, reason, status, decided_by_name, decided_at, decision_note, created_at.
 * Pending first, then newest.
 */
const getCorrectionRequests = async (req, res) => {
  try {
    const { status } = req.query;

    let query = `
      SELECT 
        cr.request_id,
        cr.employee_id,
        e.full_name AS employee_name,
        COALESCE(t.team_name, 'No team') AS team_name,
        u_emp.role,
        cr.date,
        cr.requested_status,
        cr.status_at_request,
        cr.reason,
        cr.status,
        e_decider.full_name AS decided_by_name,
        cr.decided_at,
        cr.decision_note,
        cr.created_at
      FROM AttendanceCorrectionRequest cr
      JOIN Employee e ON cr.employee_id = e.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      LEFT JOIN User u_emp ON e.employee_id = u_emp.employee_id
      LEFT JOIN User u_decider ON cr.decided_by = u_decider.user_id
      LEFT JOIN Employee e_decider ON u_decider.employee_id = e_decider.employee_id
      WHERE 1=1
    `;
    const params = [];

    if (status !== undefined && status !== '') {
      const cleanStatus = status.trim().toLowerCase();
      const validStatuses = ['pending', 'approved', 'rejected'];
      if (!validStatuses.includes(cleanStatus)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status filter: must be one of ${validStatuses.join(', ')}`
        });
      }
      query += ` AND cr.status = ?`;
      params.push(cleanStatus);
    }

    query += ` ORDER BY CASE WHEN cr.status = 'pending' THEN 0 ELSE 1 END, cr.created_at DESC, cr.request_id DESC`;

    const [rows] = await db.query(query, params);

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error('Error in getCorrectionRequests:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch correction requests',
      error: error.message
    });
  }
};

/**
 * PATCH /api/attendance/corrections/:id
 * Roles: hr, admin_manager
 * Body: { status 'approved'|'rejected', note (required, 1-255 chars) }
 */
const reviewCorrectionRequest = async (req, res) => {
  let connection;
  try {
    const { id } = req.params;
    const { status, note } = req.body || {};
    const { role: userRole, user_id, employee_id: userEmpId } = req.user;

    const parsedId = parseInt(id, 10);
    if (isNaN(parsedId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid request ID: must be an integer'
      });
    }

    if (!status || !['approved', 'rejected'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "status must be either 'approved' or 'rejected'"
      });
    }

    if (!note || typeof note !== 'string' || note.trim().length === 0 || note.trim().length > 255) {
      return res.status(400).json({
        success: false,
        message: 'note is required and must be between 1 and 255 characters'
      });
    }

    const cleanNote = note.trim();

    // Check request existence and authority
    const [reqRows] = await db.query(`
      SELECT 
        cr.*,
        u_emp.role AS requester_role,
        u_emp.user_id AS requester_user_id
      FROM AttendanceCorrectionRequest cr
      JOIN Employee e ON cr.employee_id = e.employee_id
      LEFT JOIN User u_emp ON e.employee_id = u_emp.employee_id
      WHERE cr.request_id = ?
    `, [parsedId]);

    if (reqRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Correction request with ID ${parsedId} not found`
      });
    }

    const request = reqRows[0];

    // Nobody decides their own request (403)
    if (request.employee_id === userEmpId || request.requester_user_id === user_id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You cannot decide your own correction request'
      });
    }

    // HR decides ONLY requests from role employee
    if (userRole === 'hr' && request.requester_role !== 'employee') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: HR may only decide correction requests from employee accounts'
      });
    }

    // Check if already decided
    if (request.status !== 'pending') {
      return res.status(409).json({
        success: false,
        message: `Conflict: Correction request is already ${request.status}`
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    // Re-lock the request row
    const [lockedReqRows] = await connection.query(
      `SELECT * FROM AttendanceCorrectionRequest WHERE request_id = ? FOR UPDATE`,
      [parsedId]
    );

    if (lockedReqRows.length === 0 || lockedReqRows[0].status !== 'pending') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'Conflict: Correction request has already been decided'
      });
    }

    if (status === 'rejected') {
      await connection.query(
        `UPDATE AttendanceCorrectionRequest 
         SET status = 'rejected', decided_by = ?, decided_at = NOW(), decision_note = ?
         WHERE request_id = ?`,
        [user_id, cleanNote, parsedId]
      );
      await connection.commit();

      return res.status(200).json({
        success: true,
        message: `Correction request ${parsedId} rejected`,
        data: {
          request_id: parsedId,
          status: 'rejected',
          decided_by: user_id,
          decision_note: cleanNote
        }
      });
    }

    // status === 'approved'
    // Re-check the attendance row with FOR UPDATE
    const [lockedAttRows] = await connection.query(
      `SELECT attendance_id, status FROM Attendance WHERE employee_id = ? AND date = ? FOR UPDATE`,
      [request.employee_id, request.date]
    );

    // Re-check approved leave covering date
    const [leaveRows] = await connection.query(
      `SELECT leave_id FROM Leave_Request 
       WHERE employee_id = ? AND status = 'approved' AND ? BETWEEN start_date AND end_date`,
      [request.employee_id, request.date]
    );

    if (leaveRows.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'Conflict: Date is covered by an approved leave request'
      });
    }

    let targetAttendanceId;
    const auditReason = (`Correction request #${parsedId}: ${cleanNote}`).substring(0, 255);

    if (lockedAttRows.length > 0) {
      const currentAtt = lockedAttRows[0];
      if (currentAtt.status === 'present' || currentAtt.status === 'leave') {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message: `Conflict: Attendance row is now '${currentAtt.status}'`
        });
      }

      // Update attendance row status
      await connection.query(
        `UPDATE Attendance SET status = ?, marked_by = ?, marked_at = NOW() WHERE attendance_id = ?`,
        [request.requested_status, user_id, currentAtt.attendance_id]
      );
      targetAttendanceId = currentAtt.attendance_id;

      // Write AttendanceAudit row
      await connection.query(
        `INSERT INTO AttendanceAudit (attendance_id, old_status, new_status, changed_by, reason)
         VALUES (?, ?, ?, ?, ?)`,
        [targetAttendanceId, currentAtt.status, request.requested_status, user_id, auditReason]
      );
    } else {
      // No row exists: INSERT it
      const [insertAtt] = await connection.query(
        `INSERT INTO Attendance (employee_id, date, status, marked_by, marked_at)
         VALUES (?, ?, ?, ?, NOW())`,
        [request.employee_id, request.date, request.requested_status, user_id]
      );
      targetAttendanceId = insertAtt.insertId;

      // Write AttendanceAudit row with old_status NULL
      await connection.query(
        `INSERT INTO AttendanceAudit (attendance_id, old_status, new_status, changed_by, reason)
         VALUES (?, NULL, ?, ?, ?)`,
        [targetAttendanceId, request.requested_status, user_id, auditReason]
      );
    }

    // Mark request approved
    await connection.query(
      `UPDATE AttendanceCorrectionRequest 
       SET status = 'approved', decided_by = ?, decided_at = NOW(), decision_note = ?
       WHERE request_id = ?`,
      [user_id, cleanNote, parsedId]
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: `Correction request ${parsedId} approved successfully`,
      data: {
        request_id: parsedId,
        attendance_id: targetAttendanceId,
        status: 'approved',
        decided_by: user_id,
        decision_note: cleanNote
      }
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rbErr) {}
    }
    console.error('Error in reviewCorrectionRequest:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to review correction request',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

module.exports = {
  getAttendance,
  loginAttendance,
  checkoutAttendance,
  getTodayAttendance,
  getRosterAttendance,
  markAttendance,
  createCorrectionRequest,
  getMyCorrectionRequests,
  getCorrectionRequests,
  reviewCorrectionRequest
};



