const { GoogleGenerativeAI } = require('@google/generative-ai');
const db = require('../config/db');
const { calculateAttendancePercentage } = require('../utils/attendanceMath');

const OFFICE_START_HOUR = 10;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const FALLBACK_CACHE_TTL_MS = 60 * 1000; // 60 seconds

const EXCLUDE_ADMIN_SQL = "NOT EXISTS (SELECT 1 FROM User ua WHERE ua.employee_id = e.employee_id AND ua.role = 'admin_manager')";

let insightsCache = {
  timestamp: 0,
  insights: null,
  source: null
};

/**
 * GET /api/hr/summary
 * Role-scoped: hr, admin_manager
 * Returns company-wide HR metrics using CURDATE():
 * - employees: { total, active, inactive, on_leave }
 * - pending_leave
 * - open_escalated_chats
 * - pending_anomalies
 * - held_payments
 * - latest_payroll: { month, year, gross_total, net_total }
 * - attendance_today: { present, absent, half_day, leave, logged_in }
 * - corrections_last_7_days
 * 
 * Additions:
 * - pending_corrections
 * - headcount_by_team
 * - payroll_by_team_6m
 * - leave_by_type_this_month
 * - employees_without_salary
 * - late_today
 * - recent_activity
 * - attendance_concerns
 * - high_leave_usage
 */
const getHrSummary = async (req, res) => {
  try {
    // 1. Employees counts (excluding admin_manager)
    const [empRows] = await db.query(`
      SELECT 
        COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN e.employment_status = 'active' THEN 1 ELSE 0 END), 0) AS active,
        COALESCE(SUM(CASE WHEN e.employment_status = 'inactive' THEN 1 ELSE 0 END), 0) AS inactive,
        COALESCE(SUM(CASE WHEN e.employment_status = 'on-leave' THEN 1 ELSE 0 END), 0) AS on_leave
      FROM Employee e
      WHERE ${EXCLUDE_ADMIN_SQL}
    `);

    const employees = {
      total: parseInt(empRows[0].total, 10) || 0,
      active: parseInt(empRows[0].active, 10) || 0,
      inactive: parseInt(empRows[0].inactive, 10) || 0,
      on_leave: parseInt(empRows[0].on_leave, 10) || 0
    };

    // 2. Pending leave
    const [leaveRows] = await db.query(
      `SELECT COUNT(*) AS pending_leave FROM Leave_Request WHERE status = 'pending'`
    );
    const pending_leave = parseInt(leaveRows[0].pending_leave, 10) || 0;

    // 3. Open escalated chats
    const [chatRows] = await db.query(
      `SELECT COUNT(*) AS open_escalated_chats FROM ChatQuery WHERE status = 'open' AND escalated = 1`
    );
    const open_escalated_chats = parseInt(chatRows[0].open_escalated_chats, 10) || 0;

    // 4. Pending anomalies
    const [anomalyRows] = await db.query(
      `SELECT COUNT(*) AS pending_anomalies FROM AnomalyFlag WHERE status = 'pending'`
    );
    const pending_anomalies = parseInt(anomalyRows[0].pending_anomalies, 10) || 0;

    // 5. Held payments
    const [heldRows] = await db.query(
      `SELECT COUNT(*) AS held_payments FROM Payroll WHERE payment_status = 'held'`
    );
    const held_payments = parseInt(heldRows[0].held_payments, 10) || 0;

    // 6. Latest payroll (latest month with records, company-wide, never after current month)
    const [payrollRows] = await db.query(`
      SELECT month, year, SUM(gross_pay) AS gross_total, SUM(net_pay) AS net_total
      FROM Payroll
      WHERE (year < YEAR(CURDATE())) OR (year = YEAR(CURDATE()) AND month <= MONTH(CURDATE()))
      GROUP BY year, month
      ORDER BY year DESC, month DESC
      LIMIT 1
    `);

    let latest_payroll = null;
    if (payrollRows.length > 0) {
      latest_payroll = {
        month: payrollRows[0].month,
        year: payrollRows[0].year,
        gross_total: parseFloat(payrollRows[0].gross_total) || 0,
        net_total: parseFloat(payrollRows[0].net_total) || 0
      };
    }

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
          SELECT 1 FROM User ua WHERE ua.employee_id = a.employee_id AND ua.role = 'admin_manager'
        )
    `);

    const attendance_today = {
      present: parseInt(attRows[0].present, 10) || 0,
      absent: parseInt(attRows[0].absent, 10) || 0,
      half_day: parseInt(attRows[0].half_day, 10) || 0,
      leave: parseInt(attRows[0].leave, 10) || 0,
      logged_in: parseInt(attRows[0].logged_in, 10) || 0
    };

    // 8. Corrections last 7 days (AttendanceAudit)
    const [auditRows] = await db.query(
      `SELECT COUNT(*) AS corrections_last_7_days 
       FROM AttendanceAudit 
       WHERE changed_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`
    );
    const corrections_last_7_days = parseInt(auditRows[0].corrections_last_7_days, 10) || 0;

    // 9. Pending corrections (AttendanceCorrectionRequest)
    const [corrRows] = await db.query(
      `SELECT COUNT(*) AS pending_corrections FROM AttendanceCorrectionRequest WHERE status = 'pending'`
    );
    const pending_corrections = parseInt(corrRows[0].pending_corrections, 10) || 0;

    // 10. Headcount by team [{team_id, team_name, count}] (NULL team shown as "No team")
    const [headcountRows] = await db.query(`
      SELECT 
        e.team_id,
        COALESCE(t.team_name, 'No team') AS team_name,
        COUNT(*) AS count
      FROM Employee e
      LEFT JOIN Team t ON e.team_id = t.team_id
      WHERE ${EXCLUDE_ADMIN_SQL}
      GROUP BY e.team_id, t.team_name
      ORDER BY e.team_id ASC
    `);
    const headcount_by_team = headcountRows.map(r => ({
      team_id: r.team_id,
      team_name: r.team_name,
      count: parseInt(r.count, 10) || 0
    }));

    // 11. Payroll by team 6m: last 6 months ending at current month (never after)
    const [payroll6mRows] = await db.query(`
      SELECT 
        p.year,
        p.month,
        e.team_id,
        COALESCE(t.team_name, 'No team') AS team_name,
        COALESCE(SUM(p.gross_pay), 0) AS gross_total
      FROM Payroll p
      JOIN Employee e ON p.employee_id = e.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      WHERE p.status IN ('processed', 'paid')
        AND (
          (p.year * 12 + p.month) BETWEEN (YEAR(CURDATE()) * 12 + MONTH(CURDATE()) - 5) AND (YEAR(CURDATE()) * 12 + MONTH(CURDATE()))
        )
      GROUP BY p.year, p.month, e.team_id, t.team_name
      ORDER BY p.year ASC, p.month ASC, e.team_id ASC
    `);
    const payroll_by_team_6m = payroll6mRows.map(r => ({
      year: r.year,
      month: r.month,
      team_id: r.team_id,
      team_name: r.team_name,
      gross_total: parseFloat(r.gross_total) || 0
    }));

    // 12. Leave by type this month [{leave_type, days}] (approved leave inside current month, half-day = 0.5)
    const [leaveTypeRows] = await db.query(`
      SELECT 
        leave_type,
        SUM(
          (DATEDIFF(LEAST(end_date, LAST_DAY(CURDATE())), GREATEST(start_date, DATE_FORMAT(CURDATE(), '%Y-%m-01'))) + 1)
          * CASE WHEN day_type = 'half' THEN 0.5 ELSE 1.0 END
        ) AS days
      FROM Leave_Request
      WHERE status = 'approved'
        AND end_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
        AND start_date <= LAST_DAY(CURDATE())
      GROUP BY leave_type
      ORDER BY leave_type ASC
    `);
    const leave_by_type_this_month = leaveTypeRows.map(r => ({
      leave_type: r.leave_type,
      days: parseFloat(r.days) || 0
    }));

    // 13. Employees without salary (count of employees with no SalaryStructure row effective today, excluding admin)
    const [noSalaryRows] = await db.query(`
      SELECT COUNT(*) AS count
      FROM Employee e
      WHERE ${EXCLUDE_ADMIN_SQL}
        AND NOT EXISTS (
          SELECT 1 FROM SalaryStructure s
          WHERE s.employee_id = e.employee_id AND s.effective_from <= CURDATE()
        )
    `);
    const employees_without_salary = parseInt(noSalaryRows[0].count, 10) || 0;

    // 14. Late today [{employee_id, full_name, logged_in_at, minutes_late}] after OFFICE_START_HOUR
    const [lateRows] = await db.query(`
      SELECT 
        e.employee_id,
        e.full_name,
        a.logged_in_at,
        ROUND(TIMESTAMPDIFF(SECOND, CONCAT(CURDATE(), ' ${OFFICE_START_HOUR}:00:00'), a.logged_in_at) / 60) AS minutes_late
      FROM Attendance a
      JOIN Employee e ON a.employee_id = e.employee_id
      WHERE a.date = CURDATE()
        AND ${EXCLUDE_ADMIN_SQL}
        AND a.logged_in_at IS NOT NULL
        AND a.logged_in_at > CONCAT(CURDATE(), ' ${OFFICE_START_HOUR}:00:00')
      ORDER BY minutes_late DESC
    `);
    const late_today = lateRows.map(r => ({
      employee_id: r.employee_id,
      full_name: r.full_name,
      logged_in_at: r.logged_in_at,
      minutes_late: parseInt(r.minutes_late, 10) || 0
    }));

    // 15. Recent activity: latest 10 merged from EmployeeAudit, SalaryStructure (created_by not null), AttendanceAudit
    const [eaRows] = await db.query(`
      SELECT 
        'employee_update' AS type,
        COALESCE(e_actor.full_name, u_actor.email) AS actor_name,
        e_sub.full_name AS subject_name,
        ea.field,
        ea.changed_at AS at
      FROM EmployeeAudit ea
      LEFT JOIN User u_actor ON ea.changed_by = u_actor.user_id
      LEFT JOIN Employee e_actor ON u_actor.employee_id = e_actor.employee_id
      JOIN Employee e_sub ON ea.employee_id = e_sub.employee_id
      ORDER BY ea.changed_at DESC
      LIMIT 10
    `);

    const [ssRows] = await db.query(`
      SELECT 
        'salary_update' AS type,
        COALESCE(e_actor.full_name, u_actor.email) AS actor_name,
        e_sub.full_name AS subject_name,
        ss.effective_from,
        ss.created_at AS at
      FROM SalaryStructure ss
      JOIN User u_actor ON ss.created_by = u_actor.user_id
      LEFT JOIN Employee e_actor ON u_actor.employee_id = e_actor.employee_id
      JOIN Employee e_sub ON ss.employee_id = e_sub.employee_id
      WHERE ss.created_by IS NOT NULL
      ORDER BY ss.created_at DESC
      LIMIT 10
    `);

    const [aaRows] = await db.query(`
      SELECT 
        'attendance_correction' AS type,
        COALESCE(e_actor.full_name, u_actor.email) AS actor_name,
        e_sub.full_name AS subject_name,
        aa.old_status,
        aa.new_status,
        aa.reason,
        aa.changed_at AS at
      FROM AttendanceAudit aa
      LEFT JOIN User u_actor ON aa.changed_by = u_actor.user_id
      LEFT JOIN Employee e_actor ON u_actor.employee_id = e_actor.employee_id
      JOIN Attendance a ON aa.attendance_id = a.attendance_id
      JOIN Employee e_sub ON a.employee_id = e_sub.employee_id
      ORDER BY aa.changed_at DESC
      LIMIT 10
    `);

    const mergedActivity = [
      ...eaRows.map(r => ({
        type: r.type,
        actor_name: r.actor_name,
        subject_name: r.subject_name,
        summary: r.field === 'bank_account_number'
          ? 'Updated bank account number'
          : r.field === 'bank_ifsc'
          ? 'Updated bank IFSC'
          : `Updated ${r.field}`,
        at: r.at
      })),
      ...ssRows.map(r => ({
        type: r.type,
        actor_name: r.actor_name,
        subject_name: r.subject_name,
        summary: `Updated salary structure effective from ${r.effective_from ? new Date(r.effective_from).toISOString().slice(0, 10) : ''}`,
        at: r.at
      })),
      ...aaRows.map(r => ({
        type: r.type,
        actor_name: r.actor_name,
        subject_name: r.subject_name,
        summary: r.reason || `Attendance corrected: ${r.old_status || 'none'} -> ${r.new_status}`,
        at: r.at
      }))
    ];

    mergedActivity.sort((a, b) => new Date(b.at) - new Date(a.at));
    const recent_activity = mergedActivity.slice(0, 10);

    // 16. Attendance concerns: active employees with role 'employee'
    // unexcused absent days = Attendance 'absent' rows with NO approved leave covering that date,
    // divided by Mon-Fri working days from 1st of month up to YESTERDAY.
    // Include if working_days >= 5 AND percent >= 25.
    // Skip anyone with a pending correction request. Ignore any date after today.
    const attendance_concerns = await calculateAttendanceConcerns();

    // 17. High leave usage [{employee_id, full_name, used, total}] where used/total >= 0.75 this year
    const [highLeaveRows] = await db.query(`
      SELECT 
        e.employee_id,
        e.full_name,
        COALESCE(used_tbl.used, 0) AS used,
        lb.total_days AS total
      FROM Employee e
      JOIN LeaveBalance lb ON e.employee_id = lb.employee_id AND lb.year = YEAR(CURDATE())
      LEFT JOIN (
        SELECT 
          employee_id,
          SUM((DATEDIFF(end_date, start_date) + 1) * CASE WHEN day_type = 'half' THEN 0.5 ELSE 1.0 END) AS used
        FROM Leave_Request
        WHERE status = 'approved' AND YEAR(start_date) = YEAR(CURDATE())
        GROUP BY employee_id
      ) used_tbl ON e.employee_id = used_tbl.employee_id
      WHERE lb.total_days > 0 
        AND (COALESCE(used_tbl.used, 0) / lb.total_days) >= 0.75
      ORDER BY e.employee_id ASC
    `);

    const high_leave_usage = highLeaveRows.map(r => ({
      employee_id: r.employee_id,
      full_name: r.full_name,
      used: parseFloat(r.used) || 0,
      total: parseInt(r.total, 10) || 0
    }));

    return res.status(200).json({
      success: true,
      data: {
        employees,
        pending_leave,
        open_escalated_chats,
        pending_anomalies,
        held_payments,
        latest_payroll,
        attendance_today,
        corrections_last_7_days,
        pending_corrections,
        headcount_by_team,
        payroll_by_team_6m,
        leave_by_type_this_month,
        employees_without_salary,
        late_today,
        recent_activity,
        attendance_concerns,
        high_leave_usage
      }
    });
  } catch (error) {
    console.error('Error in getHrSummary:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch HR summary',
      error: error.message
    });
  }
};

/**
 * Calculate attendance concerns for active employees with role 'employee'.
 * Working days = Mon-Fri from the 1st of the month up to YESTERDAY (relative to asOf).
 * Strict threshold: working_days >= 5 AND percent >= 25.
 * Exclude employees with a pending correction request.
 * Ignore any date after asOf.
 * 
 * @param {string|Date} [asOfDate] Optional asOf date (defaults to today). NOT exposed via HTTP.
 * @returns {Promise<Array>} Array of concern objects
 */
const calculateAttendanceConcerns = async (asOfDate) => {
  let asOf;
  if (!asOfDate) {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    asOf = `${yyyy}-${mm}-${dd}`;
  } else if (asOfDate instanceof Date) {
    const yyyy = asOfDate.getFullYear();
    const mm = String(asOfDate.getMonth() + 1).padStart(2, '0');
    const dd = String(asOfDate.getDate()).padStart(2, '0');
    asOf = `${yyyy}-${mm}-${dd}`;
  } else {
    asOf = String(asOfDate).trim().split('T')[0];
  }

  const [wDaysRow] = await db.query(`
    SELECT 
      COUNT(*) AS working_days
    FROM (
      SELECT DATE_ADD(DATE_FORMAT(?, '%Y-%m-01'), INTERVAL n.n DAY) AS d
      FROM (
        SELECT 0 n UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 
        UNION SELECT 6 UNION SELECT 7 UNION SELECT 8 UNION SELECT 9 UNION SELECT 10
        UNION SELECT 11 UNION SELECT 12 UNION SELECT 13 UNION SELECT 14 UNION SELECT 15
        UNION SELECT 16 UNION SELECT 17 UNION SELECT 18 UNION SELECT 19 UNION SELECT 20
        UNION SELECT 21 UNION SELECT 22 UNION SELECT 23 UNION SELECT 24 UNION SELECT 25
        UNION SELECT 26 UNION SELECT 27 UNION SELECT 28 UNION SELECT 29 UNION SELECT 30
      ) n
    ) dates
    WHERE d <= DATE_SUB(?, INTERVAL 1 DAY)
      AND d <= LAST_DAY(?)
      AND DAYOFWEEK(d) BETWEEN 2 AND 6
  `, [asOf, asOf, asOf]);

  const working_days = parseInt(wDaysRow[0]?.working_days, 10) || 0;

  if (working_days < 5) {
    return [];
  }

  const [absentRows] = await db.query(`
    SELECT 
      e.employee_id,
      e.full_name,
      COALESCE(t.team_name, 'No team') AS team_name,
      COALESCE(d.department_name, 'No department') AS department_name,
      COUNT(a.attendance_id) AS absent_days
    FROM Employee e
    JOIN User u ON e.employee_id = u.employee_id
    LEFT JOIN Team t ON e.team_id = t.team_id
    LEFT JOIN Department d ON e.department_id = d.department_id
    JOIN Attendance a ON e.employee_id = a.employee_id
      AND a.date >= DATE_FORMAT(?, '%Y-%m-01')
      AND a.date <= DATE_SUB(?, INTERVAL 1 DAY)
      AND a.date <= ?
      AND a.status = 'absent'
      AND NOT EXISTS (
        SELECT 1 FROM Leave_Request lr
        WHERE lr.employee_id = a.employee_id
          AND lr.status = 'approved'
          AND a.date BETWEEN lr.start_date AND lr.end_date
      )
    WHERE e.employment_status = 'active'
      AND u.role = 'employee'
      AND NOT EXISTS (
        SELECT 1 FROM AttendanceCorrectionRequest cr
        WHERE cr.employee_id = e.employee_id
          AND cr.status = 'pending'
      )
    GROUP BY e.employee_id, e.full_name, t.team_name, d.department_name
  `, [asOf, asOf, asOf]);

  const attendance_concerns = [];
  for (const row of absentRows) {
    const absent_days = parseInt(row.absent_days, 10) || 0;
    const percent = Math.round((absent_days / working_days) * 1000) / 10;
    if (percent >= 25) {
      attendance_concerns.push({
        employee_id: row.employee_id,
        full_name: row.full_name,
        team_name: row.team_name,
        department_name: row.department_name,
        absent_days,
        working_days,
        percent
      });
    }
  }

  return attendance_concerns;
};

/**
 * Build fallback insight sentences from real computed numbers.
 * Never hardcodes 100%.
 */
const buildFallbackInsights = (aggregatedData) => {
  let topLateTeam = 'none';
  let maxLate = 0;
  if (Array.isArray(aggregatedData.on_time_late_by_team)) {
    for (const t of aggregatedData.on_time_late_by_team) {
      if (t.late > maxLate) {
        maxLate = t.late;
        topLateTeam = t.team_name;
      }
    }
  }

  return [
    {
      title: "Monthly Attendance Overview",
      text: `Company attendance is currently tracking at ${aggregatedData.overall_attendance_percent}% for the current month.`
    },
    {
      title: "Daily Punctuality",
      text: `${aggregatedData.late_today_count} employee(s) logged in after the 10:00 start time today.`
    },
    {
      title: "Team Lateness Distribution",
      text: maxLate > 0
        ? `${topLateTeam} had the most late check-ins this month with ${maxLate} instances.`
        : `All teams maintained zero late check-ins this month.`
    }
  ];
};

/**
 * Generate 3 Gemini insights using aggregated numbers only.
 */
const generateAttendanceInsights = async (aggregatedData) => {
  const fallbackInsights = buildFallbackInsights(aggregatedData);

  if (!process.env.GEMINI_API_KEY) {
    return { insights: fallbackInsights, source: 'fallback' };
  }

  // Check cache
  const now = Date.now();
  if (insightsCache.insights) {
    let ttl = CACHE_TTL_MS;
    if (insightsCache.source === 'gemini') {
      ttl = CACHE_TTL_MS;
    } else {
      ttl = FALLBACK_CACHE_TTL_MS;
    }
    if ((now - insightsCache.timestamp) < ttl) {
      return { insights: insightsCache.insights, source: insightsCache.source };
    }
  }

  try {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const modelsToTry = [
      process.env.GEMINI_MODEL,
      'gemini-3.5-flash',
      'gemini-3.8-flash',
      'gemini-flash-latest'
    ].filter(Boolean);

    const prompt = `Analyze this aggregated attendance dataset and return an array of EXACTLY 3 insights.
Data:
${JSON.stringify(aggregatedData)}

Context and Rules:
1. present_today is a partial-day count for the current workday; people who have not logged in yet are NOT absent.
2. Avoid alarming wording, catastrophic phrasing, or premature panic about daily attendance numbers.
3. Stay neutral and measured when a team has fewer than 5 people.
4. Respond ONLY with a valid JSON array of exactly 3 objects.
5. Each object must have keys "title" (short 2-5 words) and "text" (1-2 neutral, professional sentences).
6. Do NOT include employee names, predictions, confidence percentages, or markdown code fences.
7. Output the raw valid JSON array directly.`;

    // Print the exact JSON payload sent to Gemini (not the key) to prove it contains no employee names
    console.log('Gemini aggregated payload:', JSON.stringify(aggregatedData));

    const fetchGemini = async () => {
      let lastErr;
      for (const modelName of modelsToTry) {
        try {
          const model = genAI.getGenerativeModel({ model: modelName });
          const res = await model.generateContent(prompt);
          return res.response.text();
        } catch (err) {
          lastErr = err;
          if (err.status === 404 || err.status === 503 || err.status === 429) continue;
          throw err;
        }
      }
      throw lastErr || new Error('No model succeeded');
    };

    // Timeout 30000ms
    let timerId = null;
    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => reject(new Error('Gemini timeout')), 30000);
    });

    let rawText;
    try {
      rawText = await Promise.race([fetchGemini(), timeoutPromise]);
    } finally {
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    }

    // Parse JSON safely with fenced-code stripping
    const cleanText = rawText.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleanText);

    if (Array.isArray(parsed) && parsed.length === 3 && parsed.every(p => p.title && p.text)) {
      insightsCache = {
        timestamp: now,
        insights: parsed,
        source: 'gemini'
      };
      return { insights: parsed, source: 'gemini' };
    }

    insightsCache = {
      timestamp: now,
      insights: fallbackInsights,
      source: 'fallback'
    };
    return { insights: fallbackInsights, source: 'fallback' };
  } catch (err) {
    console.error('generateAttendanceInsights error:', err);
    // Return fallback on any failure and cache in memory for FALLBACK_CACHE_TTL_MS
    insightsCache = {
      timestamp: now,
      insights: fallbackInsights,
      source: 'fallback'
    };
    return { insights: fallbackInsights, source: 'fallback' };
  }
};


/**
 * GET /api/hr/attendance-insight
 * Roles: hr, admin_manager
 */
const getAttendanceInsight = async (req, res) => {
  try {
    // 1. CARDS
    // overall_attendance_percent this month = (present + 0.5 * half-day) / (present + half-day + absent) * 100
    // ignore future-dated rows (date <= CURDATE())
    const [thisMonthRows] = await db.query(`
      SELECT 
        COALESCE(SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END), 0) AS present,
        COALESCE(SUM(CASE WHEN status = 'half-day' THEN 1 ELSE 0 END), 0) AS half_day,
        COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0) AS absent
      FROM Attendance
      WHERE date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
        AND date <= CURDATE()
    `);

    const tmPresent = parseInt(thisMonthRows[0].present, 10) || 0;
    const tmHalfDay = parseInt(thisMonthRows[0].half_day, 10) || 0;
    const tmAbsent = parseInt(thisMonthRows[0].absent, 10) || 0;
    const overall_attendance_percent = calculateAttendancePercentage(tmPresent, tmHalfDay, tmAbsent, 0);

    // Last month overall_attendance_percent
    const [lastMonthRows] = await db.query(`
      SELECT 
        COALESCE(SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END), 0) AS present,
        COALESCE(SUM(CASE WHEN status = 'half-day' THEN 1 ELSE 0 END), 0) AS half_day,
        COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0) AS absent
      FROM Attendance
      WHERE date >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH)
        AND date <= LAST_DAY(DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH))
    `);

    const lmPresent = parseInt(lastMonthRows[0].present, 10) || 0;
    const lmHalfDay = parseInt(lastMonthRows[0].half_day, 10) || 0;
    const lmAbsent = parseInt(lastMonthRows[0].absent, 10) || 0;
    const last_month_overall_attendance_percent = calculateAttendancePercentage(lmPresent, lmHalfDay, lmAbsent, 0);

    // present_today
    const [presTodayRows] = await db.query(`
      SELECT COUNT(*) AS count FROM Attendance WHERE date = CURDATE() AND status = 'present'
    `);
    const present_today = parseInt(presTodayRows[0].count, 10) || 0;

    // expected_today (active employees not on approved leave covering today, excluding admin)
    const [expTodayRows] = await db.query(`
      SELECT COUNT(*) AS count
      FROM Employee e
      WHERE e.employment_status = 'active'
        AND ${EXCLUDE_ADMIN_SQL}
        AND NOT EXISTS (
          SELECT 1 FROM Leave_Request lr
          WHERE lr.employee_id = e.employee_id
            AND lr.status = 'approved'
            AND CURDATE() BETWEEN lr.start_date AND lr.end_date
        )
    `);
    const expected_today = parseInt(expTodayRows[0].count, 10) || 0;

    // on_leave_this_month vs last month
    const [leaveThisMonthRows] = await db.query(`
      SELECT 
        COALESCE(SUM(
          (DATEDIFF(LEAST(end_date, LAST_DAY(CURDATE())), GREATEST(start_date, DATE_FORMAT(CURDATE(), '%Y-%m-01'))) + 1)
          * CASE WHEN day_type = 'half' THEN 0.5 ELSE 1.0 END
        ), 0) AS days
      FROM Leave_Request
      WHERE status = 'approved'
        AND end_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
        AND start_date <= LAST_DAY(CURDATE())
    `);
    const on_leave_this_month = parseFloat(leaveThisMonthRows[0].days) || 0;

    const [leaveLastMonthRows] = await db.query(`
      SELECT 
        COALESCE(SUM(
          (DATEDIFF(
            LEAST(end_date, LAST_DAY(DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH))), 
            GREATEST(start_date, DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH))
          ) + 1)
          * CASE WHEN day_type = 'half' THEN 0.5 ELSE 1.0 END
        ), 0) AS days
      FROM Leave_Request
      WHERE status = 'approved'
        AND end_date >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH)
        AND start_date <= LAST_DAY(DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH))
    `);
    const on_leave_last_month = parseFloat(leaveLastMonthRows[0].days) || 0;

    // late_today_count
    const [lateTodayRows] = await db.query(`
      SELECT COUNT(*) AS count
      FROM Attendance
      WHERE date = CURDATE()
        AND logged_in_at IS NOT NULL
        AND logged_in_at > CONCAT(CURDATE(), ' ${OFFICE_START_HOUR}:00:00')
    `);
    const late_today_count = parseInt(lateTodayRows[0].count, 10) || 0;

    const cards = {
      overall_attendance_percent,
      last_month_overall_attendance_percent,
      present_today,
      expected_today,
      on_leave_this_month,
      on_leave_last_month,
      late_today_count
    };

    // 2. WEEKLY PATTERN (last 4 completed weeks grouped Mon-Fri)
    // Find last Friday (end of last completed week)
    const [weekBounds] = await db.query(`
      SELECT 
        DATE_SUB(DATE_SUB(CURDATE(), INTERVAL (DAYOFWEEK(CURDATE()) + 1) % 7 DAY), INTERVAL 27 DAY) AS start_date,
        DATE_SUB(CURDATE(), INTERVAL (DAYOFWEEK(CURDATE()) + 1) % 7 DAY) AS end_date
    `);
    const wpStart = weekBounds[0].start_date;
    const wpEnd = weekBounds[0].end_date;

    const [patternRows] = await db.query(`
      SELECT 
        DAYOFWEEK(a.date) AS day_num,
        DAYNAME(a.date) AS weekday,
        SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) AS present,
        SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) AS absent,
        SUM(CASE WHEN a.logged_in_at IS NOT NULL AND a.logged_in_at > CONCAT(a.date, ' ${OFFICE_START_HOUR}:00:00') THEN 1 ELSE 0 END) AS late
      FROM Attendance a
      WHERE a.date >= ? AND a.date <= ?
        AND DAYOFWEEK(a.date) BETWEEN 2 AND 6
      GROUP BY DAYOFWEEK(a.date), DAYNAME(a.date)
      ORDER BY DAYOFWEEK(a.date)
    `, [wpStart, wpEnd]);

    const weekdaysOrder = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    const patternMap = {};
    for (const r of patternRows) {
      patternMap[r.weekday] = {
        weekday: r.weekday,
        present: parseInt(r.present, 10) || 0,
        absent: parseInt(r.absent, 10) || 0,
        late: parseInt(r.late, 10) || 0
      };
    }
    const weekly_pattern = weekdaysOrder.map(w => patternMap[w] || {
      weekday: w,
      present: 0,
      absent: 0,
      late: 0
    });

    // 3. ON-TIME / LATE BY TEAM (this month)
    const [teamPunctRows] = await db.query(`
      SELECT 
        e.team_id,
        COALESCE(t.team_name, 'No team') AS team_name,
        COALESCE(SUM(CASE WHEN a.logged_in_at IS NOT NULL AND a.logged_in_at <= CONCAT(a.date, ' ${OFFICE_START_HOUR}:00:00') THEN 1 ELSE 0 END), 0) AS on_time,
        COALESCE(SUM(CASE WHEN a.logged_in_at IS NOT NULL AND a.logged_in_at > CONCAT(a.date, ' ${OFFICE_START_HOUR}:00:00') THEN 1 ELSE 0 END), 0) AS late
      FROM Attendance a
      JOIN Employee e ON a.employee_id = e.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      WHERE a.date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
        AND a.date <= CURDATE()
      GROUP BY e.team_id, t.team_name
      ORDER BY e.team_id ASC
    `);

    const on_time_late_by_team = teamPunctRows.map(r => ({
      team_id: r.team_id,
      team_name: r.team_name,
      on_time: parseInt(r.on_time, 10) || 0,
      late: parseInt(r.late, 10) || 0
    }));

    // 4. LEAVE BY TYPE (this month)
    const [leaveTypeRows] = await db.query(`
      SELECT 
        leave_type,
        SUM(
          (DATEDIFF(LEAST(end_date, LAST_DAY(CURDATE())), GREATEST(start_date, DATE_FORMAT(CURDATE(), '%Y-%m-01'))) + 1)
          * CASE WHEN day_type = 'half' THEN 0.5 ELSE 1.0 END
        ) AS days
      FROM Leave_Request
      WHERE status = 'approved'
        AND end_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
        AND start_date <= LAST_DAY(CURDATE())
      GROUP BY leave_type
      ORDER BY leave_type ASC
    `);

    const leave_by_type = leaveTypeRows.map(r => ({
      leave_type: r.leave_type,
      days: parseFloat(r.days) || 0
    }));

    // 5. IRREGULARITIES
    // - repeat_late (employees with 3+ late logins this month, with count)
    const [repeatLateRows] = await db.query(`
      SELECT 
        e.employee_id,
        e.full_name,
        COUNT(*) AS count
      FROM Attendance a
      JOIN Employee e ON a.employee_id = e.employee_id
      WHERE a.date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
        AND a.date <= CURDATE()
        AND a.logged_in_at IS NOT NULL
        AND a.logged_in_at > CONCAT(a.date, ' ${OFFICE_START_HOUR}:00:00')
      GROUP BY e.employee_id, e.full_name
      HAVING COUNT(*) >= 3
      ORDER BY count DESC
    `);
    const repeat_late = repeatLateRows.map(r => ({
      employee_id: r.employee_id,
      full_name: r.full_name,
      count: parseInt(r.count, 10) || 0
    }));

    // - missing_checkout (people with a row yesterday or last working day whose checked_out_at is NULL)
    // Find last working day:
    const [lwdRow] = await db.query(`
      SELECT 
        DATE_FORMAT(
          CASE 
            WHEN DAYOFWEEK(DATE_SUB(CURDATE(), INTERVAL 1 DAY)) = 1 THEN DATE_SUB(CURDATE(), INTERVAL 3 DAY) -- Sunday -> Friday
            WHEN DAYOFWEEK(DATE_SUB(CURDATE(), INTERVAL 1 DAY)) = 7 THEN DATE_SUB(CURDATE(), INTERVAL 2 DAY) -- Saturday -> Friday
            ELSE DATE_SUB(CURDATE(), INTERVAL 1 DAY)
          END,
          '%Y-%m-%d'
        ) AS last_working_day
    `);
    const lastWorkingDay = lwdRow[0].last_working_day;

    const [mcRows] = await db.query(`
      SELECT DISTINCT e.employee_id, e.full_name, t.team_name
      FROM Attendance a
      JOIN Employee e ON a.employee_id = e.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      WHERE a.date = ?
        AND a.checked_out_at IS NULL
        AND a.status IN ('present', 'half-day', 'logged_in')
      ORDER BY e.full_name ASC
    `, [lastWorkingDay]);

    const missing_checkout = {
      count: mcRows.length,
      date: lastWorkingDay,
      names: mcRows.map(r => r.team_name ? `${r.full_name} (${r.team_name})` : r.full_name)
    };

    // - absence_cluster (teams whose absences this week are 3+ higher than last week)
    const [clusterRows] = await db.query(`
      SELECT 
        e.team_id,
        COALESCE(t.team_name, 'No team') AS team_name,
        SUM(CASE 
          WHEN a.date >= DATE_SUB(CURDATE(), INTERVAL (DAYOFWEEK(CURDATE()) + 5) % 7 DAY) 
           AND a.date <= CURDATE() 
           AND a.status = 'absent' 
          THEN 1 ELSE 0 END) AS this_week,
        SUM(CASE 
          WHEN a.date >= DATE_SUB(DATE_SUB(CURDATE(), INTERVAL (DAYOFWEEK(CURDATE()) + 5) % 7 DAY), INTERVAL 7 DAY) 
           AND a.date < DATE_SUB(CURDATE(), INTERVAL (DAYOFWEEK(CURDATE()) + 5) % 7 DAY) 
           AND a.status = 'absent' 
          THEN 1 ELSE 0 END) AS last_week
      FROM Attendance a
      JOIN Employee e ON a.employee_id = e.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      GROUP BY e.team_id, t.team_name
    `);

    const absence_cluster = clusterRows
      .map(r => {
        const this_week = parseInt(r.this_week, 10) || 0;
        const last_week = parseInt(r.last_week, 10) || 0;
        return {
          team_id: r.team_id,
          team_name: r.team_name,
          this_week,
          last_week,
          diff: this_week - last_week
        };
      })
      .filter(c => c.diff >= 3);

    const irregularities = {
      repeat_late,
      missing_checkout,
      absence_cluster
    };

    // 6. INSIGHTS (Instant rule-based fallback without blocking for Gemini)
    const aggregatedPayload = {
      overall_attendance_percent,
      last_month_overall_attendance_percent,
      expected_today,
      present_today,
      late_today_count,
      weekly_pattern,
      on_time_late_by_team,
      leave_by_type
    };

    const fallbackInsights = buildFallbackInsights(aggregatedPayload);

    return res.status(200).json({
      success: true,
      message: 'Attendance insight metrics retrieved',
      data: {
        cards,
        weekly_pattern,
        on_time_late_by_team,
        leave_by_type,
        irregularities,
        insights: fallbackInsights,
        insights_source: 'rules'
      }
    });
  } catch (error) {
    console.error('Error in getAttendanceInsight:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch attendance insights',
      error: error.message
    });
  }
};

/**
 * GET /api/hr/attendance-insight/ai
 * Roles: hr, admin_manager
 * Returns only Gemini insights (with memory cache and 30s fallback timeout)
 */
const getAttendanceInsightAi = async (req, res) => {
  try {
    const now = Date.now();
    if (insightsCache.insights) {
      let ttl = CACHE_TTL_MS;
      if (insightsCache.source === 'gemini') {
        ttl = CACHE_TTL_MS;
      } else {
        ttl = FALLBACK_CACHE_TTL_MS;
      }
      if ((now - insightsCache.timestamp) < ttl) {
        return res.status(200).json({
          success: true,
          message: 'Cached attendance insights retrieved',
          data: {
            insights: insightsCache.insights,
            insights_source: insightsCache.source
          }
        });
      }
    }

    // Build aggregated numbers needed for Gemini
    const [thisMonthRows] = await db.query(`
      SELECT 
        COALESCE(SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END), 0) AS present,
        COALESCE(SUM(CASE WHEN status = 'half-day' THEN 1 ELSE 0 END), 0) AS half_day,
        COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0) AS absent
      FROM Attendance
      WHERE date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
        AND date <= CURDATE()
    `);
    const tmPresent = parseInt(thisMonthRows[0].present, 10) || 0;
    const tmHalfDay = parseInt(thisMonthRows[0].half_day, 10) || 0;
    const tmAbsent = parseInt(thisMonthRows[0].absent, 10) || 0;
    const overall_attendance_percent = calculateAttendancePercentage(tmPresent, tmHalfDay, tmAbsent, 0);

    const [lastMonthRows] = await db.query(`
      SELECT 
        COALESCE(SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END), 0) AS present,
        COALESCE(SUM(CASE WHEN status = 'half-day' THEN 1 ELSE 0 END), 0) AS half_day,
        COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0) AS absent
      FROM Attendance
      WHERE date >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH)
        AND date <= LAST_DAY(DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH))
    `);
    const lmPresent = parseInt(lastMonthRows[0].present, 10) || 0;
    const lmHalfDay = parseInt(lastMonthRows[0].half_day, 10) || 0;
    const lmAbsent = parseInt(lastMonthRows[0].absent, 10) || 0;
    const last_month_overall_attendance_percent = calculateAttendancePercentage(lmPresent, lmHalfDay, lmAbsent, 0);

    const [presTodayRows] = await db.query(`
      SELECT COUNT(*) AS count FROM Attendance WHERE date = CURDATE() AND status = 'present'
    `);
    const present_today = parseInt(presTodayRows[0].count, 10) || 0;

    const [expTodayRows] = await db.query(`
      SELECT COUNT(*) AS count
      FROM Employee e
      WHERE e.employment_status = 'active'
        AND ${EXCLUDE_ADMIN_SQL}
        AND NOT EXISTS (
          SELECT 1 FROM Leave_Request lr
          WHERE lr.employee_id = e.employee_id
            AND lr.status = 'approved'
            AND CURDATE() BETWEEN lr.start_date AND lr.end_date
        )
    `);
    const expected_today = parseInt(expTodayRows[0].count, 10) || 0;

    const [lateTodayRows] = await db.query(`
      SELECT COUNT(*) AS count
      FROM Attendance
      WHERE date = CURDATE()
        AND logged_in_at IS NOT NULL
        AND logged_in_at > CONCAT(CURDATE(), ' ${OFFICE_START_HOUR}:00:00')
    `);
    const late_today_count = parseInt(lateTodayRows[0].count, 10) || 0;

    const [weekBounds] = await db.query(`
      SELECT 
        DATE_SUB(DATE_SUB(CURDATE(), INTERVAL (DAYOFWEEK(CURDATE()) + 1) % 7 DAY), INTERVAL 27 DAY) AS start_date,
        DATE_SUB(CURDATE(), INTERVAL (DAYOFWEEK(CURDATE()) + 1) % 7 DAY) AS end_date
    `);
    const wpStart = weekBounds[0].start_date;
    const wpEnd = weekBounds[0].end_date;

    const [patternRows] = await db.query(`
      SELECT 
        DAYOFWEEK(a.date) AS day_num,
        DAYNAME(a.date) AS weekday,
        SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) AS present,
        SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) AS absent,
        SUM(CASE WHEN a.logged_in_at IS NOT NULL AND a.logged_in_at > CONCAT(a.date, ' ${OFFICE_START_HOUR}:00:00') THEN 1 ELSE 0 END) AS late
      FROM Attendance a
      WHERE a.date >= ? AND a.date <= ?
        AND DAYOFWEEK(a.date) BETWEEN 2 AND 6
      GROUP BY DAYOFWEEK(a.date), DAYNAME(a.date)
      ORDER BY DAYOFWEEK(a.date)
    `, [wpStart, wpEnd]);

    const weekdaysOrder = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    const patternMap = {};
    for (const r of patternRows) {
      patternMap[r.weekday] = {
        weekday: r.weekday,
        present: parseInt(r.present, 10) || 0,
        absent: parseInt(r.absent, 10) || 0,
        late: parseInt(r.late, 10) || 0
      };
    }
    const weekly_pattern = [];
    let wIdx = 0;
    while (wIdx < weekdaysOrder.length) {
      const wName = weekdaysOrder[wIdx];
      if (patternMap[wName]) {
        weekly_pattern.push(patternMap[wName]);
      } else {
        weekly_pattern.push({
          weekday: wName,
          present: 0,
          absent: 0,
          late: 0
        });
      }
      wIdx += 1;
    }

    const [teamPunctRows] = await db.query(`
      SELECT 
        e.team_id,
        COALESCE(t.team_name, 'No team') AS team_name,
        COALESCE(SUM(CASE WHEN a.logged_in_at IS NOT NULL AND a.logged_in_at <= CONCAT(a.date, ' ${OFFICE_START_HOUR}:00:00') THEN 1 ELSE 0 END), 0) AS on_time,
        COALESCE(SUM(CASE WHEN a.logged_in_at IS NOT NULL AND a.logged_in_at > CONCAT(a.date, ' ${OFFICE_START_HOUR}:00:00') THEN 1 ELSE 0 END), 0) AS late
      FROM Attendance a
      JOIN Employee e ON a.employee_id = e.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      WHERE a.date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
        AND a.date <= CURDATE()
      GROUP BY e.team_id, t.team_name
      ORDER BY e.team_id ASC
    `);

    const on_time_late_by_team = [];
    let tpIdx = 0;
    while (tpIdx < teamPunctRows.length) {
      const r = teamPunctRows[tpIdx];
      on_time_late_by_team.push({
        team_id: r.team_id,
        team_name: r.team_name,
        on_time: parseInt(r.on_time, 10) || 0,
        late: parseInt(r.late, 10) || 0
      });
      tpIdx += 1;
    }

    const [leaveTypeRows] = await db.query(`
      SELECT 
        leave_type,
        SUM(
          (DATEDIFF(LEAST(end_date, LAST_DAY(CURDATE())), GREATEST(start_date, DATE_FORMAT(CURDATE(), '%Y-%m-01'))) + 1)
          * CASE WHEN day_type = 'half' THEN 0.5 ELSE 1.0 END
        ) AS days
      FROM Leave_Request
      WHERE status = 'approved'
        AND end_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
        AND start_date <= LAST_DAY(CURDATE())
      GROUP BY leave_type
      ORDER BY leave_type ASC
    `);

    const leave_by_type = [];
    let ltIdx = 0;
    while (ltIdx < leaveTypeRows.length) {
      const r = leaveTypeRows[ltIdx];
      let dVal = 0;
      if (r.days) {
        dVal = parseFloat(r.days);
      }
      leave_by_type.push({
        leave_type: r.leave_type,
        days: dVal
      });
      ltIdx += 1;
    }

    const aggregatedPayload = {
      overall_attendance_percent,
      last_month_overall_attendance_percent,
      expected_today,
      present_today,
      late_today_count,
      weekly_pattern,
      on_time_late_by_team,
      leave_by_type
    };

    const { insights, source } = await generateAttendanceInsights(aggregatedPayload);

    return res.status(200).json({
      success: true,
      message: 'AI attendance insights generated',
      data: {
        insights,
        insights_source: source
      }
    });
  } catch (error) {
    console.error('getAttendanceInsightAi error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to generate AI attendance insights',
      error: error.message
    });
  }
};

module.exports = {
  getHrSummary,
  getAttendanceInsight,
  getAttendanceInsightAi,
  calculateAttendanceConcerns,
  buildFallbackInsights
};

