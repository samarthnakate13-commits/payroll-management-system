const db = require('../config/db');
const {
  ALLOWED_LEAVE_TYPES,
  parseDateParts,
  calculateWorkingDays,
  getLeaveBalanceSummary
} = require('../utils/leaveCounting');

const LEAVE_SELECT_FIELDS = `
  lr.leave_id,
  lr.employee_id,
  e.full_name AS employee_name,
  e.team_id,
  t.team_name,
  lr.leave_type,
  lr.start_date,
  lr.end_date,
  lr.day_type,
  lr.status,
  lr.reason,
  lr.approved_by,
  u_approver.email AS approved_by_email
`;

/**
 * GET /api/leaves
 * Role-scoped list of leave requests:
 * - admin_manager → ALL leave requests
 * - hr → ALL leave requests (read-only)
 * - leader → ONLY leave requests for employees in their own team
 * - employee → ONLY their own leave requests
 * Optional query params: ?status= (pending/approved/rejected)
 */
const getLeaves = async (req, res) => {
  try {
    const { employee_id, role } = req.user;
    const { status, employee_id: filterEmpId, scope } = req.query;

    let query = `
      SELECT ${LEAVE_SELECT_FIELDS}
      FROM Leave_Request lr
      JOIN Employee e ON lr.employee_id = e.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      LEFT JOIN User u_approver ON lr.approved_by = u_approver.user_id
      WHERE 1=1
    `;
    const params = [];

    if (scope === 'mine') {
      query += ` AND lr.employee_id = ?`;
      params.push(employee_id);
    } else {
      // Role scoping
      if (role === 'admin_manager' || role === 'hr') {
        // Company-wide read access with optional employee_id filter
        if (filterEmpId !== undefined && filterEmpId !== '') {
          const parsedEmpId = parseInt(filterEmpId, 10);
          if (isNaN(parsedEmpId)) {
            return res.status(400).json({
              success: false,
              message: 'Invalid employee_id parameter: must be an integer'
            });
          }
          query += ` AND lr.employee_id = ?`;
          params.push(parsedEmpId);
        }
      } else if (role === 'leader') {
        query += ` AND e.team_id = (SELECT team_id FROM Employee WHERE employee_id = ?)`;
        params.push(employee_id);
      } else if (role === 'employee') {
        query += ` AND lr.employee_id = ?`;
        params.push(employee_id);
      } else {
        return res.status(403).json({
          success: false,
          message: `Forbidden: Role '${role}' is not authorized to view leave requests`
        });
      }
    }

    // Optional status filter
    if (status !== undefined && status !== '') {
      const validStatuses = ['pending', 'approved', 'rejected'];
      const normalizedStatus = status.trim().toLowerCase();
      if (!validStatuses.includes(normalizedStatus)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status parameter: must be one of ${validStatuses.join(', ')}`
        });
      }
      query += ` AND lr.status = ?`;
      params.push(normalizedStatus);
    }

    query += ` ORDER BY lr.leave_id ASC`;

    const [rows] = await db.query(query, params);

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error('Error fetching leave requests:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch leave requests',
      error: error.message
    });
  }
};

/**
 * POST /api/leaves
 * Employee submits a leave request for themselves.
 * All roles can submit (everyone is an employee too).
 * Body: { leave_type, start_date, end_date, reason, day_type }
 * Status defaults to 'pending'. approved_by is NULL on creation.
 */
const createLeave = async (req, res) => {
  try {
    const { employee_id } = req.user;
    const { leave_type, start_date, end_date, reason, day_type } = req.body;

    // Validate required fields
    if (!leave_type || typeof leave_type !== 'string' || leave_type.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: "leave_type is required ('casual' or 'sick')"
      });
    }

    const cleanLeaveType = leave_type.trim().toLowerCase();
    if (!ALLOWED_LEAVE_TYPES.includes(cleanLeaveType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid leave_type: allowed types are 'casual' and 'sick' only"
      });
    }

    if (!start_date) {
      return res.status(400).json({
        success: false,
        message: 'start_date is required (YYYY-MM-DD)'
      });
    }

    if (!end_date) {
      return res.status(400).json({
        success: false,
        message: 'end_date is required (YYYY-MM-DD)'
      });
    }

    // Validate day_type
    let normalizedDayType = 'full';
    if (day_type) {
      normalizedDayType = day_type.trim().toLowerCase();
    }
    if (normalizedDayType !== 'full' && normalizedDayType !== 'half') {
      return res.status(400).json({
        success: false,
        message: "Invalid day_type: must be either 'full' or 'half'"
      });
    }

    // Validate date format
    const startParts = parseDateParts(start_date);
    const endParts = parseDateParts(end_date);
    if (isNaN(startParts.year) || isNaN(startParts.month) || isNaN(startParts.day)) {
      return res.status(400).json({
        success: false,
        message: 'start_date is not a valid date'
      });
    }
    if (isNaN(endParts.year) || isNaN(endParts.month) || isNaN(endParts.day)) {
      return res.status(400).json({
        success: false,
        message: 'end_date is not a valid date'
      });
    }

    // Half requires start_date == end_date
    if (normalizedDayType === 'half') {
      if (startParts.dateStr !== endParts.dateStr) {
        return res.status(400).json({
          success: false,
          message: 'Half-day leave requires start_date and end_date to be the same'
        });
      }
    }

    // end_date must be >= start_date
    if (endParts.dateStr < startParts.dateStr) {
      return res.status(400).json({
        success: false,
        message: 'end_date must be on or after start_date'
      });
    }

    // Block start_date in the past (400)
    const [todayRows] = await db.query('SELECT CURDATE() AS today');
    let todayStr = '';
    if (todayRows[0].today instanceof Date) {
      todayStr = todayRows[0].today.toISOString().slice(0, 10);
    } else {
      todayStr = String(todayRows[0].today).slice(0, 10);
    }

    if (startParts.dateStr < todayStr) {
      return res.status(400).json({
        success: false,
        message: 'Leave start_date cannot be in the past'
      });
    }

    // Block overlap with the same employee's pending or approved leave (400)
    const [overlapRows] = await db.query(
      `SELECT leave_id FROM Leave_Request
       WHERE employee_id = ?
         AND status IN ('pending', 'approved')
         AND start_date <= ? AND end_date >= ?
       LIMIT 1`,
      [employee_id, endParts.dateStr, startParts.dateStr]
    );

    if (overlapRows.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Leave request overlaps with an existing pending or approved leave'
      });
    }

    // Calculate requested working days (excluding Saturday and Sunday)
    const requestedDays = calculateWorkingDays(startParts.dateStr, endParts.dateStr, normalizedDayType);
    if (requestedDays === 0) {
      return res.status(400).json({
        success: false,
        message: 'Leave request contains only weekend days or no working days'
      });
    }

    // Pending requests reserve balance (balance check = used + pending + new <= 12)
    // Clip counting to the year (cross-year leave must not double count)
    const yearsToCheck = [startParts.year];
    if (endParts.year !== startParts.year) {
      yearsToCheck.push(endParts.year);
    }

    for (const yr of yearsToCheck) {
      const daysInYear = calculateWorkingDays(startParts.dateStr, endParts.dateStr, normalizedDayType, yr);
      if (daysInYear > 0) {
        const [balRows] = await db.query(
          `SELECT total_days FROM LeaveBalance WHERE employee_id = ? AND year = ?`,
          [employee_id, yr]
        );
        let totalDays = 12;
        if (balRows.length > 0) {
          totalDays = Number(balRows[0].total_days);
        }

        const [existingLeaves] = await db.query(
          `SELECT start_date, end_date, day_type, status
           FROM Leave_Request
           WHERE employee_id = ?
             AND status IN ('approved', 'pending')
             AND (YEAR(start_date) = ? OR YEAR(end_date) = ?)`,
          [employee_id, yr, yr]
        );

        let usedDays = 0;
        let pendingDays = 0;
        for (const el of existingLeaves) {
          const elDays = calculateWorkingDays(el.start_date, el.end_date, el.day_type, yr);
          if (el.status === 'approved') {
            usedDays += elDays;
          } else if (el.status === 'pending') {
            pendingDays += elDays;
          }
        }

        const newTotal = usedDays + pendingDays + daysInYear;
        if (newTotal > totalDays) {
          return res.status(400).json({
            success: false,
            message: 'Not enough leave days remaining'
          });
        }
      }
    }

    let cleanReason = null;
    if (reason && typeof reason === 'string') {
      cleanReason = reason.trim();
    }

    const initialStatus = 'pending';
    const approvedBy = null;

    const [result] = await db.query(
      `INSERT INTO Leave_Request (employee_id, leave_type, start_date, end_date, day_type, status, reason, approved_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [employee_id, cleanLeaveType, startParts.dateStr, endParts.dateStr, normalizedDayType, initialStatus, cleanReason, approvedBy]
    );

    // Fetch the created row
    const [newRow] = await db.query(
      `SELECT ${LEAVE_SELECT_FIELDS}
       FROM Leave_Request lr
       JOIN Employee e ON lr.employee_id = e.employee_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       LEFT JOIN User u_approver ON lr.approved_by = u_approver.user_id
       WHERE lr.leave_id = ?`,
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Leave request submitted successfully',
      data: newRow[0]
    });
  } catch (error) {
    console.error('Error creating leave request:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create leave request',
      error: error.message
    });
  }
};

/**
 * PATCH /api/leaves/:id
 * Approve or reject a leave request.
 * - admin_manager → can approve/reject leave requests made by a leader OR by hr
 * - leader → can approve/reject ONLY leave requests for employees in their team
 * - hr, employee → 403 (read-only / no access to this action)
 * Body: { status } — must be 'approved' or 'rejected'
 * Wrapped in a transaction, SELECT ... FOR UPDATE, writes EmployeeAudit on approve/reject.
 */
const reviewLeave = async (req, res) => {
  let connection;
  try {
    const leaveId = parseInt(req.params.id, 10);
    if (isNaN(leaveId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid leave ID: must be an integer'
      });
    }

    const { role, employee_id, user_id } = req.user;

    // Only admin_manager and leader can approve/reject
    if (role !== 'admin_manager' && role !== 'leader') {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Role '${role}' cannot approve or reject leave requests`
      });
    }

    const { status } = req.body;

    if (!status || !['approved', 'rejected'].includes(status.trim().toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: "Invalid status: must be either 'approved' or 'rejected'"
      });
    }

    const normalizedStatus = status.trim().toLowerCase();

    connection = await db.getConnection();
    await connection.beginTransaction();

    // Fetch the leave request with SELECT ... FOR UPDATE
    const [existing] = await connection.query(
      `SELECT lr.leave_id, lr.employee_id, lr.start_date, lr.end_date, lr.day_type, lr.status, e.team_id,
              u_req.role AS requester_role
       FROM Leave_Request lr
       JOIN Employee e ON lr.employee_id = e.employee_id
       LEFT JOIN User u_req ON e.employee_id = u_req.employee_id
       WHERE lr.leave_id = ?
       FOR UPDATE`,
      [leaveId]
    );

    if (existing.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `Leave request with ID ${leaveId} not found`
      });
    }

    const leaveRow = existing[0];

    // admin_manager can decide requests made by a leader OR by hr (403 on a normal employee's request)
    if (role === 'admin_manager') {
      if (leaveRow.requester_role !== 'leader' && leaveRow.requester_role !== 'hr') {
        await connection.rollback();
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Admin can only review leave requests made by team leaders or HR'
        });
      }
    }

    // Leader can decide only requests from employees of their own team who are not themselves
    if (role === 'leader') {
      if (leaveRow.employee_id === employee_id) {
        await connection.rollback();
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Leaders cannot review their own leave requests'
        });
      }

      const [leaderRow] = await connection.query(
        `SELECT team_id FROM Employee WHERE employee_id = ?`,
        [employee_id]
      );
      if (leaderRow.length === 0 || leaveRow.team_id !== leaderRow[0].team_id) {
        await connection.rollback();
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Leaders can only review leave requests for their own team'
        });
      }
    }

    // Prevent re-reviewing already decided leaves
    if (leaveRow.status !== 'pending') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: `Leave request ${leaveId} has already been ${leaveRow.status} and cannot be changed`
      });
    }

    // If approving, verify that requested days do not exceed employee's remaining days
    if (normalizedStatus === 'approved') {
      const startParts = parseDateParts(leaveRow.start_date);
      const endParts = parseDateParts(leaveRow.end_date);
      const yearsToCheck = [startParts.year];
      if (endParts.year !== startParts.year) {
        yearsToCheck.push(endParts.year);
      }

      for (const yr of yearsToCheck) {
        const daysInYear = calculateWorkingDays(startParts.dateStr, endParts.dateStr, leaveRow.day_type, yr);
        if (daysInYear > 0) {
          const [balanceRows] = await connection.query(
            `SELECT total_days FROM LeaveBalance WHERE employee_id = ? AND year = ?`,
            [leaveRow.employee_id, yr]
          );
          let totalDays = 12;
          if (balanceRows.length > 0) {
            totalDays = Number(balanceRows[0].total_days);
          }

          const [existingLeaves] = await connection.query(
            `SELECT leave_id, start_date, end_date, day_type, status
             FROM Leave_Request
             WHERE employee_id = ?
               AND status = 'approved'
               AND (YEAR(start_date) = ? OR YEAR(end_date) = ?)`,
            [leaveRow.employee_id, yr, yr]
          );

          let usedDays = 0;
          for (const el of existingLeaves) {
            usedDays += calculateWorkingDays(el.start_date, el.end_date, el.day_type, yr);
          }

          if (usedDays + daysInYear > totalDays) {
            await connection.rollback();
            return res.status(409).json({
              success: false,
              message: 'Cannot approve: request days exceed remaining leave days'
            });
          }
        }
      }
    }

    // Update the leave request
    await connection.query(
      `UPDATE Leave_Request
       SET status = ?, approved_by = ?
       WHERE leave_id = ?`,
      [normalizedStatus, user_id, leaveId]
    );

    // Write an EmployeeAudit row (field 'leave_status') on approve/reject
    await connection.query(
      `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value)
       VALUES (?, ?, 'leave_status', ?, ?)`,
      [leaveRow.employee_id, user_id, leaveRow.status, normalizedStatus]
    );

    await connection.commit();

    // Fetch and return the updated row
    const [updatedRows] = await db.query(
      `SELECT ${LEAVE_SELECT_FIELDS}
       FROM Leave_Request lr
       JOIN Employee e ON lr.employee_id = e.employee_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       LEFT JOIN User u_approver ON lr.approved_by = u_approver.user_id
       WHERE lr.leave_id = ?`,
      [leaveId]
    );

    return res.status(200).json({
      success: true,
      message: `Leave request ${leaveId} successfully ${normalizedStatus}`,
      data: updatedRows[0]
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error reviewing leave request:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update leave request',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * GET /api/leave/balance
 * Employee only, self-scoped.
 * Returns { year, total, used, pending, remaining }
 */
const getLeaveBalance = async (req, res) => {
  try {
    const { employee_id } = req.user;

    const [curdateRows] = await db.query('SELECT YEAR(CURDATE()) AS current_year');
    const defaultYear = curdateRows[0].current_year;
    let targetYear = defaultYear;
    if (req.query.year) {
      targetYear = parseInt(req.query.year, 10);
    }

    if (isNaN(targetYear) || targetYear < 2000 || targetYear > 2100) {
      return res.status(400).json({
        success: false,
        message: 'Invalid year parameter'
      });
    }

    const summary = await getLeaveBalanceSummary(db, employee_id, targetYear);

    return res.status(200).json({
      success: true,
      year: summary.year,
      total: summary.total,
      used: summary.used,
      pending: summary.pending,
      remaining: summary.remaining,
      data: summary
    });
  } catch (error) {
    console.error('Error fetching leave balance:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch leave balance',
      error: error.message
    });
  }
};

module.exports = {
  getLeaves,
  createLeave,
  reviewLeave,
  getLeaveBalance
};
