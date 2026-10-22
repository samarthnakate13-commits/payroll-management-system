const db = require('../config/db');
const { getProjectBudgetVsActual } = require('./adminController');
const { calculateAttendancePercentage } = require('../utils/attendanceMath');

/**
 * GET /api/admin/analytics?month&year
 * Executive analytics endpoint (admin_manager only).
 * Returns real metrics for:
 * 1. forecast_series & forecast
 * 2. cost_by_department
 * 3. cost_vs_budget
 * 4. budget_runway
 * 5. attendance_trend
 * 6. attendance_by_team
 * 7. leave_by_type
 * 8. what_if_teams
 */
const getAnalytics = async (req, res) => {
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

    // 1. Forecast series (last 6 payroll months up to selected month) & Next Month Forecast
    const [trendRows] = await db.query(`
      WITH MonthlyTotals AS (
        SELECT 
          p.year,
          p.month,
          COALESCE(SUM(p.gross_pay), 0) AS gross_total
        FROM Payroll p
        WHERE (p.year < ? OR (p.year = ? AND p.month <= ?))
          AND NOT EXISTS (
            SELECT 1 FROM User u WHERE u.employee_id = p.employee_id AND u.role = 'admin_manager'
          )
        GROUP BY p.year, p.month
      ),
      WithMA AS (
        SELECT 
          year,
          month,
          gross_total,
          AVG(gross_total) OVER (ORDER BY year, month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS ma3,
          COUNT(*) OVER (ORDER BY year, month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS months_used
        FROM MonthlyTotals
      )
      SELECT year, month, gross_total, ma3, months_used
      FROM WithMA
      ORDER BY year DESC, month DESC
      LIMIT 6;
    `, [selectedYear, selectedYear, selectedMonth]);

    let estimated_gross = 0;
    let available = false;

    if (trendRows.length > 0) {
      const latest = trendRows[0];
      estimated_gross = Math.round((parseFloat(latest.ma3) || 0) * 100) / 100;
      const mUsed = parseInt(latest.months_used, 10) || 0;
      if (mUsed >= 2) {
        available = true;
      }
    }

    const forecast = {
      estimated_gross: estimated_gross,
      available: available
    };

    const forecast_series = [];
    let ti = 0;
    while (ti < trendRows.length) {
      const tr = trendRows[ti];
      forecast_series.push({
        month: parseInt(tr.month, 10),
        year: parseInt(tr.year, 10),
        gross_total: parseFloat(tr.gross_total) || 0,
        ma3: Math.round((parseFloat(tr.ma3) || 0) * 100) / 100
      });
      ti += 1;
    }
    forecast_series.reverse();

    // 2. Cost by department (for the selected month, with LAG change_percent)
    const [deptRows] = await db.query(`
      WITH DeptMonthly AS (
        SELECT 
          d.department_id,
          COALESCE(d.department_name, 'No department') AS department_name,
          p.year,
          p.month,
          COALESCE(SUM(p.gross_pay), 0) AS gross
        FROM Payroll p
        JOIN Employee e ON p.employee_id = e.employee_id
        LEFT JOIN Department d ON e.department_id = d.department_id
        WHERE (p.year < ? OR (p.year = ? AND p.month <= ?))
          AND NOT EXISTS (
            SELECT 1 FROM User u WHERE u.employee_id = p.employee_id AND u.role = 'admin_manager'
          )
        GROUP BY d.department_id, d.department_name, p.year, p.month
      ),
      WithLag AS (
        SELECT 
          department_id,
          department_name,
          year,
          month,
          gross,
          LAG(gross) OVER (PARTITION BY department_id ORDER BY year, month) AS previous_gross
        FROM DeptMonthly
      )
      SELECT 
        department_id,
        department_name,
        gross,
        previous_gross
      FROM WithLag
      WHERE year = ? AND month = ?
      ORDER BY gross DESC;
    `, [selectedYear, selectedYear, selectedMonth, selectedYear, selectedMonth]);

    const cost_by_department = [];
    let di = 0;
    while (di < deptRows.length) {
      const dr = deptRows[di];
      let deptId = null;
      if (dr.department_id !== null && dr.department_id !== undefined) {
        deptId = parseInt(dr.department_id, 10);
      }
      const gross = parseFloat(dr.gross) || 0;
      let previous_gross = null;
      if (dr.previous_gross !== null && dr.previous_gross !== undefined) {
        previous_gross = parseFloat(dr.previous_gross) || 0;
      }
      let change_percent = null;
      if (previous_gross !== null && previous_gross > 0) {
        const diff = ((gross - previous_gross) / previous_gross) * 100;
        change_percent = Math.round(diff * 10) / 10;
      }
      cost_by_department.push({
        department_id: deptId,
        department_name: dr.department_name,
        gross: gross,
        previous_gross: previous_gross,
        change_percent: change_percent
      });
      di += 1;
    }

    // 3. Cost vs budget (Reused identical helper from adminController)
    const budgetData = await getProjectBudgetVsActual(db);
    const cost_vs_budget = [];
    let bi = 0;
    while (bi < budgetData.length) {
      const b = budgetData[bi];
      cost_vs_budget.push({
        project_id: b.project_id,
        project_name: b.project_name,
        assigned_budget: b.assigned_budget,
        used: b.used,
        used_percent: b.used_percent
      });
      bi += 1;
    }

    // 4. Budget runway (Monthly burn = average gross over last 3 payroll months via project teams)
    const [projectMonthlyRows] = await db.query(`
      SELECT 
        p.project_id,
        pr.year,
        pr.month,
        COALESCE(SUM(pr.gross_pay), 0) AS month_gross
      FROM Projects p
      JOIN Team t ON t.project_id = p.project_id
      JOIN Employee e ON e.team_id = t.team_id
      JOIN Payroll pr ON pr.employee_id = e.employee_id
      WHERE pr.status IN ('processed', 'paid')
        AND (pr.year < ? OR (pr.year = ? AND pr.month <= ?))
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = pr.employee_id AND u.role = 'admin_manager'
        )
      GROUP BY p.project_id, pr.year, pr.month
      ORDER BY p.project_id ASC, pr.year DESC, pr.month DESC;
    `, [selectedYear, selectedYear, selectedMonth]);

    const projectMonthsMap = {};
    let pmi = 0;
    while (pmi < projectMonthlyRows.length) {
      const pmr = projectMonthlyRows[pmi];
      const pId = parseInt(pmr.project_id, 10);
      if (!projectMonthsMap[pId]) {
        projectMonthsMap[pId] = [];
      }
      if (projectMonthsMap[pId].length < 3) {
        projectMonthsMap[pId].push(parseFloat(pmr.month_gross) || 0);
      }
      pmi += 1;
    }

    const budget_runway = [];
    let rwi = 0;
    while (rwi < budgetData.length) {
      const proj = budgetData[rwi];
      const assigned_budget = proj.assigned_budget;
      const used = proj.used;
      const remaining = Math.max(assigned_budget - used, 0);

      const burnMonths = projectMonthsMap[proj.project_id] || [];
      let monthly_burn = 0;
      if (burnMonths.length > 0) {
        let burnSum = 0;
        let bmi = 0;
        while (bmi < burnMonths.length) {
          burnSum += burnMonths[bmi];
          bmi += 1;
        }
        monthly_burn = Math.round((burnSum / burnMonths.length) * 100) / 100;
      }

      let runway_months = null;
      let risk = 'No spend';

      if (monthly_burn > 0) {
        runway_months = Math.round((remaining / monthly_burn) * 10) / 10;
        if (runway_months < 3) {
          risk = 'High';
        } else if (runway_months <= 6) {
          risk = 'Medium';
        } else {
          risk = 'Low';
        }
      }

      budget_runway.push({
        project_id: proj.project_id,
        project_name: proj.project_name,
        assigned_budget: assigned_budget,
        used: used,
        remaining: remaining,
        monthly_burn: monthly_burn,
        runway_months: runway_months,
        risk: risk
      });
      rwi += 1;
    }

    budget_runway.sort((a, b) => {
      if (a.runway_months === null && b.runway_months === null) {
        return a.project_id - b.project_id;
      }
      if (a.runway_months === null) {
        return 1;
      }
      if (b.runway_months === null) {
        return -1;
      }
      return a.runway_months - b.runway_months;
    });

    // 5. Attendance trend (last 8 weeks, week starting Monday, oldest first)
    const [trendWeekRows] = await db.query(`
      WITH RECURSIVE Weeks AS (
        SELECT DATE_SUB(DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY), INTERVAL 7 WEEK) AS week_monday, 0 AS n
        UNION ALL
        SELECT DATE_ADD(week_monday, INTERVAL 1 WEEK), n + 1
        FROM Weeks
        WHERE n < 7
      )
      SELECT 
        w.week_monday,
        DATE_FORMAT(w.week_monday, '%e %b') AS week_start,
        COUNT(CASE WHEN a.status = 'present' THEN 1 END) AS present_cnt,
        COUNT(CASE WHEN a.status = 'half-day' THEN 1 END) AS half_day_cnt,
        COUNT(CASE WHEN a.status = 'absent' THEN 1 END) AS absent_cnt,
        COUNT(CASE WHEN a.status IN ('present', 'half-day', 'absent') THEN 1 END) AS counted_days
      FROM Weeks w
      LEFT JOIN Attendance a 
        ON a.date >= w.week_monday 
        AND a.date < DATE_ADD(w.week_monday, INTERVAL 7 DAY)
        AND a.status IN ('present', 'half-day', 'absent')
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = a.employee_id AND u.role = 'admin_manager'
        )
      GROUP BY w.week_monday, week_start
      ORDER BY w.week_monday ASC;
    `);

    const attendance_trend = [];
    let ati = 0;
    while (ati < trendWeekRows.length) {
      const twr = trendWeekRows[ati];
      const present_cnt = parseInt(twr.present_cnt, 10) || 0;
      const half_day_cnt = parseInt(twr.half_day_cnt, 10) || 0;
      const absent_cnt = parseInt(twr.absent_cnt, 10) || 0;
      const counted_days = parseInt(twr.counted_days, 10) || 0;
      const present_percent = calculateAttendancePercentage(present_cnt, half_day_cnt, absent_cnt, null);
      attendance_trend.push({
        week_start: String(twr.week_start).trim(),
        present_percent: present_percent,
        counted_days: counted_days
      });
      ati += 1;
    }

    // 6. Attendance by team (last 30 days)
    const [attTeamRows] = await db.query(`
      SELECT 
        t.team_id,
        t.team_name,
        COUNT(CASE WHEN a.status = 'present' THEN 1 END) AS present_cnt,
        COUNT(CASE WHEN a.status = 'half-day' THEN 1 END) AS half_day_cnt,
        COUNT(CASE WHEN a.status = 'absent' THEN 1 END) AS absent_cnt,
        COUNT(CASE WHEN a.status IN ('present', 'half-day', 'absent') THEN 1 END) AS counted_days
      FROM Team t
      LEFT JOIN Employee e ON e.team_id = t.team_id
      LEFT JOIN Attendance a 
        ON a.employee_id = e.employee_id
        AND a.date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
        AND a.date <= CURDATE()
        AND a.status IN ('present', 'half-day', 'absent')
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = a.employee_id AND u.role = 'admin_manager'
        )
      GROUP BY t.team_id, t.team_name
      ORDER BY t.team_id ASC;
    `);

    const attendance_by_team = [];
    let abti = 0;
    while (abti < attTeamRows.length) {
      const atr = attTeamRows[abti];
      const present_cnt = parseInt(atr.present_cnt, 10) || 0;
      const half_day_cnt = parseInt(atr.half_day_cnt, 10) || 0;
      const absent_cnt = parseInt(atr.absent_cnt, 10) || 0;
      const counted_days = parseInt(atr.counted_days, 10) || 0;
      const present_percent = calculateAttendancePercentage(present_cnt, half_day_cnt, absent_cnt, null);
      attendance_by_team.push({
        team_id: parseInt(atr.team_id, 10),
        team_name: atr.team_name,
        present_percent: present_percent,
        counted_days: counted_days
      });
      abti += 1;
    }

    // 7. Leave by type (approved in selected calendar year)
    const [leaveRows] = await db.query(`
      SELECT 
        lr.leave_type,
        COALESCE(SUM(CASE WHEN lr.day_type = 'half' THEN 0.5 ELSE (DATEDIFF(lr.end_date, lr.start_date) + 1) END), 0) AS days,
        COUNT(*) AS requests
      FROM Leave_Request lr
      WHERE lr.status = 'approved'
        AND YEAR(lr.start_date) = ?
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = lr.employee_id AND u.role = 'admin_manager'
        )
      GROUP BY lr.leave_type
      ORDER BY days DESC;
    `, [selectedYear]);

    const leave_by_type = [];
    let lti = 0;
    while (lti < leaveRows.length) {
      const lr = leaveRows[lti];
      leave_by_type.push({
        leave_type: lr.leave_type,
        days: parseFloat(lr.days) || 0,
        requests: parseInt(lr.requests, 10) || 0
      });
      lti += 1;
    }

    // 8. What-if teams (gross per team for selected month/year, matching overview by_team)
    const [teamGrossRows] = await db.query(`
      SELECT 
        t.team_id AS team_id,
        COALESCE(t.team_name, 'No team') AS team_name,
        COALESCE(SUM(p.gross_pay), 0) AS base_monthly
      FROM Payroll p
      JOIN Employee e ON p.employee_id = e.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      WHERE p.month = ? AND p.year = ?
        AND NOT EXISTS (
          SELECT 1 FROM User u WHERE u.employee_id = p.employee_id AND u.role = 'admin_manager'
        )
      GROUP BY t.team_id, t.team_name
      ORDER BY (CASE WHEN t.team_id IS NULL THEN 1 ELSE 0 END), t.team_name ASC;
    `, [selectedMonth, selectedYear]);

    const what_if_teams = [];
    let wti = 0;
    while (wti < teamGrossRows.length) {
      const tgr = teamGrossRows[wti];
      let teamId = null;
      if (tgr.team_id !== null && tgr.team_id !== undefined) {
        teamId = parseInt(tgr.team_id, 10);
      }
      what_if_teams.push({
        team_id: teamId,
        team_name: tgr.team_name,
        base_monthly: parseFloat(tgr.base_monthly) || 0
      });
      wti += 1;
    }

    return res.status(200).json({
      success: true,
      data: {
        month: selectedMonth,
        year: selectedYear,
        forecast_series: forecast_series,
        forecast: forecast,
        cost_by_department: cost_by_department,
        cost_vs_budget: cost_vs_budget,
        budget_runway: budget_runway,
        attendance_trend: attendance_trend,
        attendance_by_team: attendance_by_team,
        leave_by_type: leave_by_type,
        what_if_teams: what_if_teams
      }
    });
  } catch (error) {
    console.error('Error fetching admin analytics:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch analytics data',
      error: error.message
    });
  }
};

module.exports = {
  getAnalytics
};
