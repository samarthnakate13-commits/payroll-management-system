const db = require('../config/db');

const ANOMALY_SELECT_FIELDS = `
  a.flag_id,
  a.payroll_id,
  e.employee_id,
  e.full_name AS employee_name,
  e.team_id,
  t.team_name,
  p.month,
  p.year,
  p.gross_pay,
  p.payment_status,
  a.deviation_percent,
  a.status,
  a.reviewed_by,
  u.email AS reviewed_by_email,
  a.reviewed_at,
  a.resolution_note
`;

/**
 * GET /api/anomalies
 * Role-scoped list of anomalies:
 * - admin_manager: see ALL anomalies (pending/approved/rejected)
 * - hr: see ALL anomalies, read-only
 * - leader: see ONLY anomalies for employees in their own team, read-only
 * - employee: NO access (403)
 * Optional query parameter: ?status= (pending/approved/rejected)
 */
const getAnomalies = async (req, res) => {
  try {
    const { employee_id, role } = req.user;
    const { status } = req.query;

    if (role === 'employee' || role === 'leader') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Access denied to anomaly records'
      });
    }

    let query = `
      SELECT ${ANOMALY_SELECT_FIELDS}
      FROM AnomalyFlag a
      JOIN Payroll p ON a.payroll_id = p.payroll_id
      JOIN Employee e ON p.employee_id = e.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      LEFT JOIN User u ON a.reviewed_by = u.user_id
      WHERE 1=1
    `;
    const params = [];

    // Role scoping
    if (role === 'admin_manager' || role === 'hr') {
      // Company-wide read access
    } else {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Role '${role}' is not authorized to view anomalies`
      });
    }

    // Optional status filter
    if (status !== undefined && status !== '') {
      const validStatuses = ['pending', 'approved', 'dismissed', 'rejected'];
      const normalizedStatus = status.trim().toLowerCase();
      if (!validStatuses.includes(normalizedStatus)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status parameter: must be one of ${validStatuses.join(', ')}`
        });
      }
      query += ` AND a.status = ?`;
      params.push(normalizedStatus);
    }

    query += ` ORDER BY a.flag_id ASC`;

    const [rows] = await db.query(query, params);

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error('Error fetching anomalies:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch anomaly records',
      error: error.message
    });
  }
};

/**
 * PATCH /api/anomalies/:id
 * admin_manager ONLY.
 * Updates AnomalyFlag status ('approved', 'dismissed', or 'rejected') and resolution_note.
 * Sets reviewed_by = req.user.user_id and reviewed_at = NOW().
 * If approved or dismissed -> Payroll.payment_status = 'released'.
 * If rejected -> Payroll.payment_status = 'held'.
 * Audits to EmployeeAudit (field = 'anomaly_decision', old_value = 'pending', new_value = '<status>: <note>').
 */
const reviewAnomaly = async (req, res) => {
  let connection;
  try {
    const flagId = parseInt(req.params.id, 10);
    if (isNaN(flagId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid anomaly flag ID: must be an integer'
      });
    }

    const { status, resolution_note } = req.body || {};

    const validDecisions = ['approved', 'dismissed', 'rejected'];
    if (!status || !validDecisions.includes(String(status).trim().toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: "Invalid status: must be one of 'approved', 'dismissed', 'rejected'"
      });
    }

    if (!resolution_note || typeof resolution_note !== 'string' || resolution_note.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'resolution_note is required'
      });
    }

    const normalizedStatus = String(status).trim().toLowerCase();
    const cleanNote = resolution_note.trim();

    connection = await db.getConnection();
    await connection.beginTransaction();

    // SELECT flag joined to Payroll with FOR UPDATE
    const [flagRows] = await connection.query(
      `SELECT a.flag_id, a.status AS flag_status, a.payroll_id, p.employee_id, p.status AS payroll_status, p.payment_status
       FROM AnomalyFlag a
       JOIN Payroll p ON a.payroll_id = p.payroll_id
       WHERE a.flag_id = ?
       FOR UPDATE`,
      [flagId]
    );

    if (flagRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `Anomaly flag with ID ${flagId} not found`
      });
    }

    const flagRecord = flagRows[0];

    // If flag is not pending, return 409
    if (flagRecord.flag_status !== 'pending') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'This anomaly was already decided'
      });
    }

    // If payroll status is paid, return 409
    if (flagRecord.payroll_status === 'paid') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'Cannot review anomaly for paid payroll'
      });
    }

    let targetPaymentStatus = 'held';
    if (normalizedStatus === 'approved' || normalizedStatus === 'dismissed') {
      targetPaymentStatus = 'released';
    } else {
      targetPaymentStatus = 'held';
    }

    await connection.query(
      `UPDATE AnomalyFlag
       SET status = ?, resolution_note = ?, reviewed_by = ?, reviewed_at = NOW()
       WHERE flag_id = ?`,
      [normalizedStatus, cleanNote, req.user.user_id, flagId]
    );

    await connection.query(
      `UPDATE Payroll
       SET payment_status = ?
       WHERE payroll_id = ?`,
      [targetPaymentStatus, flagRecord.payroll_id]
    );

    // Write one EmployeeAudit row (truncated to 255)
    const auditNewValue = `${normalizedStatus}: ${cleanNote}`.substring(0, 255);
    await connection.query(
      `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
       VALUES (?, ?, 'anomaly_decision', 'pending', ?, NOW())`,
      [flagRecord.employee_id, req.user.user_id, auditNewValue]
    );

    await connection.commit();

    // Fetch and return the updated row
    const [updatedRows] = await db.query(
      `SELECT ${ANOMALY_SELECT_FIELDS}
       FROM AnomalyFlag a
       JOIN Payroll p ON a.payroll_id = p.payroll_id
       JOIN Employee e ON p.employee_id = e.employee_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       LEFT JOIN User u ON a.reviewed_by = u.user_id
       WHERE a.flag_id = ?`,
      [flagId]
    );

    return res.status(200).json({
      success: true,
      message: `Anomaly flag ${flagId} successfully updated to '${normalizedStatus}'`,
      payroll_payment_status: targetPaymentStatus,
      data: updatedRows[0]
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackErr) {
        console.error('Rollback error:', rollbackErr);
      }
    }
    console.error('Error reviewing anomaly:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update anomaly record',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

module.exports = {
  getAnomalies,
  reviewAnomaly
};
