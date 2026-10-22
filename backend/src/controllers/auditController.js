const db = require('../config/db');

/**
 * Neutralize CSV cell value against formula injection and escape quotes
 */
function sanitizeCsvCell(val) {
  if (val === null || val === undefined) {
    return '""';
  }
  let str = String(val);
  const firstChar = str.charAt(0);
  if (firstChar === '=' || firstChar === '+' || firstChar === '-' || firstChar === '@') {
    str = "'" + str;
  } else if (str.includes('-> =') || str.includes('-> +') || str.includes('-> -') || str.includes('-> @')) {
    str = "'" + str;
  }
  const escaped = str.replace(/"/g, '""');
  return '"' + escaped + '"';
}

/**
 * Build the base UNION ALL SQL query across real audit tables
 */
function getAuditUnionSql() {
  return `
    SELECT 
      ea.changed_at AS \`when\`,
      'employee' AS \`source\`,
      ea.field AS \`action\`,
      COALESCE(act_e.full_name, act_u.email) AS \`actor_name\`,
      act_u.role AS \`actor_role\`,
      act_u.user_id AS \`actor_id\`,
      ea.employee_id AS \`employee_id\`,
      subj_e.full_name AS \`subject_employee_name\`,
      (CASE 
        WHEN ea.old_value IS NULL THEN ea.new_value
        ELSE CONCAT(ea.old_value, ' -> ', ea.new_value)
      END) AS \`detail\`
    FROM EmployeeAudit ea
    JOIN User act_u ON ea.changed_by = act_u.user_id
    LEFT JOIN Employee act_e ON act_u.employee_id = act_e.employee_id
    LEFT JOIN Employee subj_e ON ea.employee_id = subj_e.employee_id

    UNION ALL

    SELECT 
      aa.changed_at AS \`when\`,
      'attendance' AS \`source\`,
      'attendance_correction' AS \`action\`,
      COALESCE(act_e.full_name, act_u.email) AS \`actor_name\`,
      act_u.role AS \`actor_role\`,
      act_u.user_id AS \`actor_id\`,
      att.employee_id AS \`employee_id\`,
      subj_e.full_name AS \`subject_employee_name\`,
      CONCAT(COALESCE(aa.old_status, 'none'), ' -> ', aa.new_status, ' | Reason: ', aa.reason) AS \`detail\`
    FROM AttendanceAudit aa
    JOIN User act_u ON aa.changed_by = act_u.user_id
    LEFT JOIN Employee act_e ON act_u.employee_id = act_e.employee_id
    JOIN Attendance att ON aa.attendance_id = att.attendance_id
    LEFT JOIN Employee subj_e ON att.employee_id = subj_e.employee_id

    UNION ALL

    SELECT 
      ss.created_at AS \`when\`,
      'salary' AS \`source\`,
      'salary_structure_created' AS \`action\`,
      COALESCE(act_e.full_name, act_u.email, 'System/Unknown') AS \`actor_name\`,
      COALESCE(act_u.role, 'system') AS \`actor_role\`,
      act_u.user_id AS \`actor_id\`,
      ss.employee_id AS \`employee_id\`,
      subj_e.full_name AS \`subject_employee_name\`,
      CONCAT('Basic: ', ss.basic_pay, ', HRA: ', ss.hra, ', DA: ', ss.da, ', Other: ', ss.other_allowances, ', Effective: ', ss.effective_from) AS \`detail\`
    FROM SalaryStructure ss
    LEFT JOIN User act_u ON ss.created_by = act_u.user_id
    LEFT JOIN Employee act_e ON act_u.employee_id = act_e.employee_id
    LEFT JOIN Employee subj_e ON ss.employee_id = subj_e.employee_id

    UNION ALL

    SELECT 
      p.processed_at AS \`when\`,
      'payroll' AS \`source\`,
      CONCAT('payroll_', p.status) AS \`action\`,
      COALESCE(act_e.full_name, act_u.email, 'System') AS \`actor_name\`,
      COALESCE(act_u.role, 'system') AS \`actor_role\`,
      act_u.user_id AS \`actor_id\`,
      p.employee_id AS \`employee_id\`,
      subj_e.full_name AS \`subject_employee_name\`,
      CONCAT('Period: ', p.month, '/', p.year, ' | Gross: ', p.gross_pay, ' | Net: ', p.net_pay, ' | Status: ', p.status) AS \`detail\`
    FROM Payroll p
    LEFT JOIN User act_u ON p.processed_by = act_u.user_id
    LEFT JOIN Employee act_e ON act_u.employee_id = act_e.employee_id
    LEFT JOIN Employee subj_e ON p.employee_id = subj_e.employee_id
    WHERE p.processed_at IS NOT NULL

    UNION ALL

    SELECT 
      af.reviewed_at AS \`when\`,
      'anomaly' AS \`source\`,
      CONCAT('anomaly_', af.status) AS \`action\`,
      COALESCE(act_e.full_name, act_u.email, 'System') AS \`actor_name\`,
      COALESCE(act_u.role, 'system') AS \`actor_role\`,
      act_u.user_id AS \`actor_id\`,
      p.employee_id AS \`employee_id\`,
      subj_e.full_name AS \`subject_employee_name\`,
      CONCAT('Status: ', af.status, ' | Deviation: ', COALESCE(af.deviation_percent, 0), '% | Note: ', COALESCE(af.resolution_note, 'none')) AS \`detail\`
    FROM AnomalyFlag af
    JOIN Payroll p ON af.payroll_id = p.payroll_id
    LEFT JOIN User act_u ON af.reviewed_by = act_u.user_id
    LEFT JOIN Employee act_e ON act_u.employee_id = act_e.employee_id
    LEFT JOIN Employee subj_e ON p.employee_id = subj_e.employee_id
    WHERE af.reviewed_at IS NOT NULL
  `;
}

/**
 * Build dynamic WHERE clauses for audit queries
 */
function buildAuditFilters(queryParams) {
  const { from, to, source, actor_id, employee_id, search } = queryParams;

  let whereClauses = ['1=1'];
  let values = [];

  if (from !== undefined && from !== null && from.trim() !== '') {
    const fromVal = from.trim();
    if (fromVal.length === 10) {
      whereClauses.push('`when` >= ?');
      values.push(fromVal + ' 00:00:00');
    } else {
      whereClauses.push('`when` >= ?');
      values.push(fromVal);
    }
  }

  if (to !== undefined && to !== null && to.trim() !== '') {
    const toVal = to.trim();
    if (toVal.length === 10) {
      whereClauses.push('`when` <= ?');
      values.push(toVal + ' 23:59:59');
    } else {
      whereClauses.push('`when` <= ?');
      values.push(toVal);
    }
  }

  if (source !== undefined && source !== null && source.trim() !== '') {
    whereClauses.push('LOWER(`source`) = LOWER(?)');
    values.push(source.trim());
  }

  if (actor_id !== undefined && actor_id !== null && actor_id !== '') {
    const parsedActorId = parseInt(actor_id, 10);
    if (!isNaN(parsedActorId)) {
      whereClauses.push('`actor_id` = ?');
      values.push(parsedActorId);
    }
  }

  if (employee_id !== undefined && employee_id !== null && employee_id !== '') {
    const parsedEmpId = parseInt(employee_id, 10);
    if (!isNaN(parsedEmpId)) {
      whereClauses.push('`employee_id` = ?');
      values.push(parsedEmpId);
    }
  }

  if (search !== undefined && search !== null && search.trim() !== '') {
    const searchPattern = '%' + search.trim().toLowerCase() + '%';
    whereClauses.push(
      '(LOWER(`action`) LIKE ? OR LOWER(`actor_name`) LIKE ? OR LOWER(`subject_employee_name`) LIKE ? OR LOWER(`detail`) LIKE ?)'
    );
    values.push(searchPattern);
    values.push(searchPattern);
    values.push(searchPattern);
    values.push(searchPattern);
  }

  return {
    whereSql: whereClauses.join(' AND '),
    values
  };
}

/**
 * GET /api/admin/audit
 * Admin only.
 * Query: from, to, source, actor_id, employee_id, search, page, limit
 */
const getAuditLog = async (req, res) => {
  try {
    let pageNum = 1;
    if (req.query.page !== undefined && req.query.page !== '') {
      const p = parseInt(req.query.page, 10);
      if (!isNaN(p) && p > 0) {
        pageNum = p;
      }
    }

    let limitNum = 25;
    if (req.query.limit !== undefined && req.query.limit !== '') {
      const l = parseInt(req.query.limit, 10);
      if (!isNaN(l) && l > 0) {
        if (l > 100) {
          limitNum = 100;
        } else {
          limitNum = l;
        }
      }
    }

    const offset = (pageNum - 1) * limitNum;
    const { whereSql, values } = buildAuditFilters(req.query);
    const unionSql = getAuditUnionSql();

    // Count total rows matching filters
    const countQuery = `
      SELECT COUNT(*) AS total
      FROM (${unionSql}) AS audit_table
      WHERE ${whereSql}
    `;
    const [countRows] = await db.query(countQuery, values);
    const total = countRows[0].total;

    // Fetch page of rows
    const dataQuery = `
      SELECT 
        \`when\`,
        \`source\`,
        \`action\`,
        \`actor_name\`,
        \`actor_role\`,
        \`subject_employee_name\`,
        \`detail\`
      FROM (${unionSql}) AS audit_table
      WHERE ${whereSql}
      ORDER BY \`when\` DESC
      LIMIT ? OFFSET ?
    `;
    const dataParams = [...values, limitNum, offset];
    const [rows] = await db.query(dataQuery, dataParams);

    const formattedRows = rows.map((r, index) => {
      let whenStr = null;
      if (r.when) {
        const d = new Date(r.when);
        if (!isNaN(d.getTime())) {
          whenStr = d.toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).replace('T', ' ');
        } else {
          whenStr = String(r.when);
        }
      }
      return {
        id: offset + index + 1,
        when: whenStr,
        source: r.source,
        action: r.action,
        actor_name: r.actor_name,
        actor_role: r.actor_role,
        subject_employee_name: r.subject_employee_name,
        detail: r.detail,
        who: r.actor_name,
        subject: r.subject_employee_name
      };
    });

    const totalPages = Math.ceil(total / limitNum);

    return res.status(200).json({
      success: true,
      data: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages,
        rows: formattedRows
      }
    });
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch audit logs',
      error: error.message
    });
  }
};

/**
 * GET /api/admin/audit/export
 * Admin only.
 * Returns text/csv, attachment audit-log-YYYY-MM-DD.csv, max 5000 rows.
 */
const exportAuditLog = async (req, res) => {
  try {
    const { whereSql, values } = buildAuditFilters(req.query);
    const unionSql = getAuditUnionSql();

    const dataQuery = `
      SELECT 
        \`when\`,
        \`source\`,
        \`action\`,
        \`actor_name\`,
        \`actor_role\`,
        \`subject_employee_name\`,
        \`detail\`
      FROM (${unionSql}) AS audit_table
      WHERE ${whereSql}
      ORDER BY \`when\` DESC
      LIMIT 5000
    `;
    const [rows] = await db.query(dataQuery, values);

    const csvHeaders = ['When', 'Source', 'Action', 'Actor Name', 'Actor Role', 'Subject Employee', 'Detail'];
    const csvLines = [csvHeaders.join(',')];

    for (let i = 0; i < rows.length; i = i + 1) {
      const r = rows[i];
      let whenStr = '';
      if (r.when) {
        const d = new Date(r.when);
        if (!isNaN(d.getTime())) {
          whenStr = d.toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).replace('T', ' ');
        } else {
          whenStr = String(r.when);
        }
      }

      const lineCells = [
        sanitizeCsvCell(whenStr),
        sanitizeCsvCell(r.source),
        sanitizeCsvCell(r.action),
        sanitizeCsvCell(r.actor_name),
        sanitizeCsvCell(r.actor_role),
        sanitizeCsvCell(r.subject_employee_name),
        sanitizeCsvCell(r.detail)
      ];

      csvLines.push(lineCells.join(','));
    }

    const csvContent = csvLines.join('\n');

    const today = new Date();
    const yyyy = today.getFullYear();
    let mm = today.getMonth() + 1;
    if (mm < 10) {
      mm = '0' + mm;
    }
    let dd = today.getDate();
    if (dd < 10) {
      dd = '0' + dd;
    }
    const filename = `audit-log-${yyyy}-${mm}-${dd}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    return res.status(200).send(csvContent);
  } catch (error) {
    console.error('Error exporting audit log:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to export audit log',
      error: error.message
    });
  }
};

module.exports = {
  getAuditLog,
  exportAuditLog
};
