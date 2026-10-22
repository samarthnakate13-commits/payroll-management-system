import { apiFetch } from '../../api';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

function delay(ms) {
  let duration = 400;
  if (typeof ms === 'number') {
    duration = ms;
  }
  return new Promise(function (resolve) {
    setTimeout(resolve, duration);
  });
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

function getTodayDateString() {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const now = new Date();
  const dayName = days[now.getDay()];
  const day = now.getDate();
  const monthName = MONTH_NAMES[now.getMonth()];
  const year = now.getFullYear();
  return dayName + ', ' + day + ' ' + monthName + ' ' + year;
}

export async function getDashboard() {
  const [summaryRes, approvalsRes] = await Promise.all([
    apiFetch('/admin/summary'),
    apiFetch('/admin/approvals'),
  ]);

  let summary = {};
  if (summaryRes && summaryRes.data) {
    summary = summaryRes.data;
  }

  let approvalsList = [];
  if (approvalsRes && approvalsRes.data) {
    approvalsList = approvalsRes.data;
  }

  let approvalsCount = 0;
  if (approvalsRes && typeof approvalsRes.count === 'number') {
    approvalsCount = approvalsRes.count;
  } else {
    approvalsCount = approvalsList.length;
  }

  let bossName = 'Admin';
  try {
    const token = localStorage.getItem('token');
    if (token) {
      const parts = token.split('.');
      if (parts.length === 3) {
        const payload = JSON.parse(atob(parts[1]));
        if (payload) {
          if (payload.full_name) {
            bossName = payload.full_name;
          } else if (payload.name) {
            bossName = payload.name;
          }
        }
      }
    }
  } catch (err) {
    bossName = 'Admin';
  }

  let pendingAnomalies = 0;
  if (summary.attention && summary.attention.pending_anomalies !== undefined) {
    pendingAnomalies = summary.attention.pending_anomalies;
  }

  let rawDue = {};
  if (summary.payroll_due) {
    rawDue = summary.payroll_due;
  }

  let dueMonthNum = 1;
  if (rawDue.month) {
    dueMonthNum = rawDue.month;
  }
  const dueMonthName = MONTH_NAMES[dueMonthNum - 1];

  let dueYear = new Date().getFullYear();
  if (rawDue.year) {
    dueYear = rawDue.year;
  }

  let dueExists = false;
  if (rawDue.exists) {
    dueExists = true;
  }

  let dueRunCount = 0;
  if (rawDue.run_count) {
    dueRunCount = rawDue.run_count;
  }

  const payrollDue = {
    month: dueMonthNum,
    year: dueYear,
    monthName: dueMonthName,
    exists: dueExists,
    runCount: dueRunCount,
  };

  let activeEmps = 0;
  if (summary.employees && summary.employees.active !== undefined) {
    activeEmps = summary.employees.active;
  }

  let heldAnomalies = 0;
  if (summary.attention && summary.attention.held_payments !== undefined) {
    heldAnomalies = summary.attention.held_payments;
  }

  let awaitingCount = 0;
  let awaitingNet = 0;
  if (summary.awaiting_payment) {
    if (summary.awaiting_payment.count !== undefined) {
      awaitingCount = summary.awaiting_payment.count;
    }
    if (summary.awaiting_payment.net_total !== undefined) {
      awaitingNet = summary.awaiting_payment.net_total;
    }
  }

  const kpis = {
    activeEmployees: activeEmps,
    pendingApprovals: approvalsCount,
    anomaliesOnHold: heldAnomalies,
    awaitingPayment: awaitingCount,
    awaitingPaymentNetTotal: awaitingNet,
  };

  let rawAtt = {};
  if (summary.attendance_today) {
    rawAtt = summary.attendance_today;
  }

  let present = 0;
  if (rawAtt.present !== undefined) {
    present = rawAtt.present;
  }
  let absent = 0;
  if (rawAtt.absent !== undefined) {
    absent = rawAtt.absent;
  }
  let loggedIn = 0;
  if (rawAtt.logged_in !== undefined) {
    loggedIn = rawAtt.logged_in;
  }
  let halfDay = 0;
  if (rawAtt.half_day !== undefined) {
    halfDay = rawAtt.half_day;
  }
  let leave = 0;
  if (rawAtt.leave !== undefined) {
    leave = rawAtt.leave;
  }
  const leaveHalf = halfDay + leave;

  let presentPct = 0;
  if (activeEmps > 0) {
    presentPct = Math.round((present / activeEmps) * 100);
  }

  const attendanceOverview = {
    presentPercentage: presentPct,
    totalEmployees: activeEmps,
    breakdown: {
      present: present,
      late: loggedIn,
      leaveHalf: leaveHalf,
      absent: absent,
    },
  };

  let rawDepts = [];
  if (summary.employees_by_department) {
    rawDepts = summary.employees_by_department;
  }
  const employeesByDepartment = [];
  let di = 0;
  while (di < rawDepts.length) {
    employeesByDepartment.push({
      departmentId: rawDepts[di].department_id,
      department: rawDepts[di].department_name,
      count: rawDepts[di].count,
    });
    di += 1;
  }

  let rawBudgets = [];
  if (summary.budget_vs_actual) {
    rawBudgets = summary.budget_vs_actual;
  }
  let sumUsed = 0;
  let sumAssigned = 0;
  let bi = 0;
  while (bi < rawBudgets.length) {
    if (rawBudgets[bi].used) {
      sumUsed += Number(rawBudgets[bi].used);
    }
    if (rawBudgets[bi].assigned_budget) {
      sumAssigned += Number(rawBudgets[bi].assigned_budget);
    }
    bi += 1;
  }
  let budgetPct = 0;
  if (sumAssigned > 0) {
    budgetPct = Math.round((sumUsed / sumAssigned) * 100);
  }
  const usedLakhs = Math.round((sumUsed / 100000) * 10) / 10;
  const totalLakhs = Math.round((sumAssigned / 100000) * 10) / 10;
  const budgetUsed = {
    usedLakhs: usedLakhs,
    totalLakhs: totalLakhs,
    percentage: budgetPct,
  };

  let rawTrends = [];
  if (summary.payroll_trend_6m) {
    rawTrends = summary.payroll_trend_6m;
  }
  const payrollCost6m = [];
  let ti = 0;
  while (ti < rawTrends.length) {
    const tr = rawTrends[ti];
    let mNum = 1;
    if (tr.month) {
      mNum = tr.month;
    }
    const mName = MONTH_SHORT[mNum - 1];
    let costVal = 0;
    if (tr.gross_total) {
      costVal = Number(tr.gross_total);
    }
    let netVal = 0;
    if (tr.net_total) {
      netVal = Number(tr.net_total);
    }
    payrollCost6m.push({
      month: mName + ' ' + tr.year,
      cost: costVal,
      net: netVal,
      employeeCount: tr.employee_count,
    });
    ti += 1;
  }

  let maxDays = null;
  let ai = 0;
  while (ai < approvalsList.length) {
    const dw = approvalsList[ai].days_waiting;
    if (dw !== null && dw !== undefined && typeof dw === 'number') {
      if (maxDays === null) {
        maxDays = dw;
      } else if (dw > maxDays) {
        maxDays = dw;
      }
    }
    ai += 1;
  }
  let earliestDays = '-';
  if (maxDays !== null) {
    earliestDays = maxDays;
  }
  const approvalsCard = {
    count: approvalsCount,
    earliestDaysWaiting: earliestDays,
  };

  const projects = [];
  let pi = 0;
  while (pi < rawBudgets.length) {
    const p = rawBudgets[pi];
    let pBudget = 0;
    if (p.assigned_budget) {
      pBudget = Number(p.assigned_budget);
    }
    let pUsed = 0;
    if (p.used) {
      pUsed = Number(p.used);
    }
    let pPct = 0;
    if (p.used_percent) {
      pPct = Number(p.used_percent);
    }
    let pTeams = 0;
    if (p.teams) {
      pTeams = Number(p.teams);
    }

    projects.push({
      id: p.project_id,
      name: p.project_name,
      budget: pBudget,
      used: pUsed,
      usedPct: pPct,
      teams: pTeams,
    });
    pi += 1;
  }

  return {
    success: true,
    data: {
      greeting: {
        bossName: bossName,
        dateStr: getTodayDateString(),
        pendingApprovalsCount: approvalsCount,
        pendingAnomaliesCount: pendingAnomalies,
      },
      payrollDue: payrollDue,
      kpis: kpis,
      attendanceOverview: attendanceOverview,
      employeesByDepartment: employeesByDepartment,
      budgetUsed: budgetUsed,
      payrollCost6m: payrollCost6m,
      approvalsCard: approvalsCard,
      projects: projects,
    },
  };
}

export async function getApprovals() {
  const res = await apiFetch('/admin/approvals');
  let list = [];
  if (res && res.data) {
    list = res.data;
  }

  const items = [];
  let i = 0;
  while (i < list.length) {
    const row = list[i];
    let daysWaiting = '-';
    if (row.days_waiting !== null && row.days_waiting !== undefined) {
      daysWaiting = row.days_waiting;
    }

    items.push({
      id: row.key,
      type: row.type,
      requestId: row.request_id,
      attendanceId: row.attendance_id,
      employeeId: row.employee_id,
      requesterName: row.requester_name,
      requesterRole: row.requester_role,
      teamName: row.team_name,
      detail: row.detail,
      reason: row.reason,
      date: row.date,
      loggedInAt: row.logged_in_at,
      checkedOutAt: row.checked_out_at,
      daysWaiting: daysWaiting,
      submittedDate: row.submitted_at,
    });
    i += 1;
  }

  return {
    success: true,
    count: items.length,
    data: items,
  };
}

export async function decideAttendanceApproval(attendanceId, status) {
  const res = await apiFetch('/admin/attendance-approvals/' + attendanceId, {
    method: 'PATCH',
    body: { status: status },
  });
  let msg = 'Attendance status confirmed successfully';
  if (res && res.message) {
    msg = res.message;
  }
  let dataObj = null;
  if (res && res.data) {
    dataObj = res.data;
  }
  return {
    success: true,
    message: msg,
    data: dataObj,
  };
}

export async function decideApproval(id, decision, note) {
  if (typeof id !== 'string') {
    throw new Error('Approval ID must be a key string (e.g. leave-12 or correction-5)');
  }

  if (id.startsWith('attendance-')) {
    const attendanceId = id.replace('attendance-', '');
    return await decideAttendanceApproval(attendanceId, decision);
  }

  let status = '';
  if (decision === 'yes' || decision === 'approve' || decision === 'approved') {
    status = 'approved';
  } else if (decision === 'no' || decision === 'reject' || decision === 'rejected') {
    status = 'rejected';
  } else {
    throw new Error("Invalid decision: must be 'yes' or 'no'");
  }

  if (id.startsWith('leave-')) {
    const requestId = id.replace('leave-', '');
    const res = await apiFetch('/leaves/' + requestId, {
      method: 'PATCH',
      body: { status: status },
    });
    let msg = 'Leave request updated successfully';
    if (res && res.message) {
      msg = res.message;
    }
    return {
      success: true,
      message: msg,
      data: { id: id, decision: decision, result: res },
    };
  } else if (id.startsWith('correction-')) {
    const requestId = id.replace('correction-', '');
    let decisionNote = '';
    if (status === 'approved') {
      if (note && note.trim().length > 0) {
        decisionNote = note.trim();
      } else {
        decisionNote = 'Approved by Admin';
      }
    } else {
      if (!note || typeof note !== 'string' || note.trim().length === 0) {
        throw new Error('A rejection note is required (1-255 characters)');
      }
      decisionNote = note.trim();
    }

    const res = await apiFetch('/attendance/corrections/' + requestId, {
      method: 'PATCH',
      body: {
        status: status,
        note: decisionNote,
      },
    });
    let msg = 'Correction request updated successfully';
    if (res && res.message) {
      msg = res.message;
    }
    return {
      success: true,
      message: msg,
      data: { id: id, decision: decision, result: res },
    };
  } else {
    throw new Error('Unrecognized approval key prefix in: ' + id);
  }
}

export async function getAnomalies() {
  const res = await apiFetch('/anomalies');
  let rawList = [];
  if (res && res.data) {
    rawList = res.data;
  }

  const items = [];
  let i = 0;
  while (i < rawList.length) {
    const row = rawList[i];
    const dev = row.deviation_percent;
    let whyHeld = 'Not enough payroll history to compare.';
    if (dev !== null && dev !== undefined) {
      const devNum = parseFloat(dev);
      if (devNum > 0) {
        whyHeld = 'Gross is ' + devNum + '% higher than the average of earlier months.';
      } else if (devNum < 0) {
        whyHeld = 'Gross is ' + Math.abs(devNum) + '% lower than the average of earlier months.';
      } else {
        whyHeld = 'Gross matches the average of earlier months.';
      }
    }

    let mNum = 1;
    if (row.month) {
      mNum = row.month;
    }
    const mName = MONTH_NAMES[mNum - 1];
    let yStr = '';
    if (row.year) {
      yStr = ' ' + row.year;
    }
    const monthStr = mName + yStr;

    let normStatus = 'pending';
    if (row.status) {
      normStatus = String(row.status).toLowerCase();
    }

    let grossVal = 0;
    if (row.gross_pay) {
      grossVal = Number(row.gross_pay);
    }

    let devVal = null;
    if (dev !== null && dev !== undefined) {
      devVal = Number(dev);
    }

    let noteVal = '';
    if (row.resolution_note) {
      noteVal = row.resolution_note;
    }

    items.push({
      id: row.flag_id,
      payrollId: row.payroll_id,
      employeeId: row.employee_id,
      employeeName: row.employee_name,
      month: monthStr,
      gross: grossVal,
      deviation: devVal,
      status: normStatus,
      paymentStatus: row.payment_status,
      note: noteVal,
      whyHeld: whyHeld,
    });
    i += 1;
  }

  // Sort: pending first, then the rest newest first (by id desc)
  items.sort((a, b) => {
    if (a.status === 'pending' && b.status !== 'pending') {
      return -1;
    } else if (a.status !== 'pending' && b.status === 'pending') {
      return 1;
    } else {
      if (b.id > a.id) {
        return 1;
      } else if (b.id < a.id) {
        return -1;
      } else {
        return 0;
      }
    }
  });

  return {
    success: true,
    data: items,
  };
}

export async function decideAnomaly(id, decision, note) {
  let status = '';
  if (decision === 'approve') {
    status = 'approved';
  } else if (decision === 'dismiss') {
    status = 'dismissed';
  } else if (decision === 'reject') {
    status = 'rejected';
  } else {
    status = decision;
  }

  const res = await apiFetch('/anomalies/' + id, {
    method: 'PATCH',
    body: {
      status: status,
      resolution_note: note,
    },
  });

  let msg = 'Anomaly decision recorded successfully';
  if (res && res.message) {
    msg = res.message;
  }

  let dataObj = { id: id, status: status };
  if (res && res.data) {
    dataObj = res.data;
  }

  return {
    success: true,
    message: msg,
    data: dataObj,
  };
}

export async function recalculateAnomaly(payrollId) {
  const res = await apiFetch('/payroll/' + payrollId + '/recalculate', {
    method: 'POST',
  });

  let msg = 'Payroll recalculated successfully';
  if (res && res.message) {
    msg = res.message;
  }

  let dataObj = null;
  if (res && res.data) {
    dataObj = res.data;
  }

  return {
    success: true,
    message: msg,
    data: dataObj,
  };
}

export async function getPayrollData(month, year) {
  let overviewUrl = '/payroll/overview';
  let preflightUrl = '/payroll/preflight';

  const params = [];
  if (month !== undefined && month !== null && month !== '') {
    params.push('month=' + encodeURIComponent(month));
  }
  if (year !== undefined && year !== null && year !== '') {
    params.push('year=' + encodeURIComponent(year));
  }
  if (params.length > 0) {
    const qStr = params.join('&');
    overviewUrl = overviewUrl + '?' + qStr;
    preflightUrl = preflightUrl + '?' + qStr;
  }

  const [overviewRes, preflightRes] = await Promise.all([
    apiFetch(overviewUrl),
    apiFetch(preflightUrl),
  ]);

  let overviewData = {};
  if (overviewRes && overviewRes.data) {
    overviewData = overviewRes.data;
  }

  let preflightData = {};
  if (preflightRes && preflightRes.data) {
    preflightData = preflightRes.data;
  }

  // 1. Months list with formatted label
  const months = [];
  if (overviewData.months && Array.isArray(overviewData.months)) {
    let mi = 0;
    while (mi < overviewData.months.length) {
      const mObj = overviewData.months[mi];
      const mNum = mObj.month;
      const yNum = mObj.year;
      let mName = 'Month ' + mNum;
      if (mNum >= 1 && mNum <= 12) {
        mName = MONTH_NAMES[mNum - 1];
      }
      months.push({
        month: mNum,
        year: yNum,
        label: mName + ' ' + yNum,
      });
      mi += 1;
    }
  }

  // 2. Selected month/year/exists
  let selectedMonth = 10;
  let selectedYear = 2026;
  let selectedExists = false;
  if (overviewData.selected) {
    if (overviewData.selected.month !== undefined && overviewData.selected.month !== null) {
      selectedMonth = overviewData.selected.month;
    }
    if (overviewData.selected.year !== undefined && overviewData.selected.year !== null) {
      selectedYear = overviewData.selected.year;
    }
    if (overviewData.selected.exists) {
      selectedExists = true;
    }
  }

  // 3. Overview figures
  let totalGross = 0;
  let netPayable = 0;
  let totalDeductions = 0;
  if (overviewData.overview) {
    totalGross = overviewData.overview.total_gross || 0;
    netPayable = overviewData.overview.net_payable || 0;
    totalDeductions = overviewData.overview.total_deductions || 0;
  }

  // 4. Salary ranges
  let salaryRanges = [];
  if (overviewData.salary_ranges && Array.isArray(overviewData.salary_ranges)) {
    salaryRanges = overviewData.salary_ranges;
  }

  // 5. 6-Month trend (gross vs net)
  const companyPayroll6m = [];
  if (overviewData.trend_6m && Array.isArray(overviewData.trend_6m)) {
    let ti = 0;
    while (ti < overviewData.trend_6m.length) {
      const item = overviewData.trend_6m[ti];
      let monthShort = 'M' + item.month;
      if (item.month >= 1 && item.month <= 12) {
        monthShort = MONTH_SHORT[item.month - 1];
      }
      companyPayroll6m.push({
        month: monthShort,
        gross: item.gross_total || 0,
        net: item.net_total || 0,
      });
      ti += 1;
    }
  }

  // 6. By team & by department
  const payrollByTeam = [];
  if (overviewData.by_team && Array.isArray(overviewData.by_team)) {
    let bti = 0;
    while (bti < overviewData.by_team.length) {
      const t = overviewData.by_team[bti];
      payrollByTeam.push({
        name: t.name,
        gross: t.gross,
        net: t.net,
        members: t.members,
      });
      bti += 1;
    }
  }

  const payrollByDepartment = [];
  if (overviewData.by_department && Array.isArray(overviewData.by_department)) {
    let bdi = 0;
    while (bdi < overviewData.by_department.length) {
      const d = overviewData.by_department[bdi];
      payrollByDepartment.push({
        name: d.name,
        gross: d.gross,
        net: d.net,
        members: d.members,
      });
      bdi += 1;
    }
  }

  // 7. Loss of pay (LOP)
  let lopCount = 0;
  let lopTotal = 0;
  let lopNote = 'No loss of pay this month';
  if (overviewData.lop) {
    lopCount = overviewData.lop.employee_count || 0;
    lopTotal = overviewData.lop.total_amount || 0;
    if (lopCount > 0) {
      let curMonthName = 'this month';
      if (selectedMonth >= 1 && selectedMonth <= 12) {
        curMonthName = MONTH_NAMES[selectedMonth - 1];
      }
      lopNote = lopCount + ' employee(s) had unapproved absences in ' + curMonthName;
    }
  }

  const lossOfPay = {
    count: lopCount,
    totalDeducted: lopTotal,
    note: lopNote,
  };

  // 8. Next month forecast
  let estGross = 0;
  let estNet = 0;
  let diffPct = null;
  let available = false;
  if (overviewData.forecast) {
    estGross = overviewData.forecast.estimated_gross || 0;
    estNet = overviewData.forecast.estimated_net || 0;
    diffPct = overviewData.forecast.diff_percent;
    if (overviewData.forecast.available) {
      available = true;
    }
  }

  const nextMonthForecast = {
    estimatedGross: estGross,
    estimatedNet: estNet,
    diffPercent: diffPct,
    available: available,
  };

  // 9. Preflight checks
  const preflightChecks = [];
  if (preflightData.checks && Array.isArray(preflightData.checks)) {
    let pci = 0;
    while (pci < preflightData.checks.length) {
      const chk = preflightData.checks[pci];
      let chkNote = '';
      if (chk.items && Array.isArray(chk.items) && chk.items.length > 0) {
        const top3 = chk.items.slice(0, 3).join(', ');
        if (chk.items.length > 3) {
          const rem = chk.items.length - 3;
          chkNote = top3 + ' and ' + rem + ' more';
        } else {
          chkNote = top3;
        }
      } else {
        if (chk.status === 'ok') {
          chkNote = 'All clear';
        } else {
          if (chk.count !== undefined && chk.count !== null) {
            chkNote = chk.count + ' affected';
          } else {
            chkNote = 'Flagged';
          }
        }
      }

      preflightChecks.push({
        item: chk.label,
        note: chkNote,
        status: chk.status || 'ok',
      });
      pci += 1;
    }
  }

  return {
    success: true,
    data: {
      months: months,
      selectedMonth: selectedMonth,
      selectedYear: selectedYear,
      selected: {
        month: selectedMonth,
        year: selectedYear,
        exists: selectedExists,
      },
      overview: {
        totalGross: totalGross,
        netPayable: netPayable,
        totalDeductions: totalDeductions,
      },
      salaryRanges: salaryRanges,
      companyPayroll6m: companyPayroll6m,
      payrollByTeam: payrollByTeam,
      payrollByDepartment: payrollByDepartment,
      lossOfPay: lossOfPay,
      nextMonthForecast: nextMonthForecast,
      preflightChecks: preflightChecks,
    },
  };
}

export async function runPayroll(month, year, confirmCurrentMonth) {
  const body = {
    month: parseInt(month, 10),
    year: parseInt(year, 10),
  };
  if (confirmCurrentMonth) {
    body.confirm_current_month = true;
  }

  try {
    const res = await apiFetch('/payroll/run', {
      method: 'POST',
      body: body,
    });
    return res;
  } catch (err) {
    let code = null;
    if (err && err.data && err.data.code) {
      code = err.data.code;
    }
    const enhancedErr = new Error(err.message || 'Failed to run payroll');
    enhancedErr.status = err.status;
    enhancedErr.code = code;
    enhancedErr.data = err.data;
    throw enhancedErr;
  }
}

export async function markMonthPaid(month, year) {
  const body = {
    month: parseInt(month, 10),
    year: parseInt(year, 10),
  };
  return await apiFetch('/payroll/mark-paid', {
    method: 'POST',
    body: body,
  });
}

export async function markPayrollPaid(payrollId) {
  return await apiFetch('/payroll/' + payrollId + '/mark-paid', {
    method: 'PATCH',
  });
}

export async function getOrganizationData() {
  const [orgRes, summaryRes] = await Promise.all([
    apiFetch('/admin/organization'),
    apiFetch('/admin/summary'),
  ]);

  let orgData = {};
  if (orgRes && orgRes.data) {
    orgData = orgRes.data;
  }

  let summaryData = {};
  if (summaryRes && summaryRes.data) {
    summaryData = summaryRes.data;
  }

  const budgetList = summaryData.budget_vs_actual || [];
  const budgetMap = {};
  let bIdx = 0;
  while (bIdx < budgetList.length) {
    const b = budgetList[bIdx];
    budgetMap[b.project_id] = b;
    bIdx += 1;
  }

  const rawDepts = orgData.departments || [];
  const departments = [];
  let dIdx = 0;
  while (dIdx < rawDepts.length) {
    const d = rawDepts[dIdx];
    let hc = 0;
    if (d.active_headcount !== undefined) {
      hc = d.active_headcount;
    } else if (d.headcount !== undefined) {
      hc = d.headcount;
    }
    let headName = null;
    if (d.head) {
      headName = d.head;
    }
    let headIdVal = null;
    if (d.head_id) {
      headIdVal = d.head_id;
    }
    departments.push({
      id: d.id,
      name: d.name,
      headcount: hc,
      head: headName,
      head_id: headIdVal,
    });
    dIdx += 1;
  }

  const rawTeams = orgData.teams || [];
  const teams = [];
  let tIdx = 0;
  while (tIdx < rawTeams.length) {
    const t = rawTeams[tIdx];
    let mCount = 0;
    if (t.active_member_count !== undefined) {
      mCount = t.active_member_count;
    } else if (t.membersCount !== undefined) {
      mCount = t.membersCount;
    }
    let hasLeader = false;
    if (t.has_leader) {
      hasLeader = true;
    } else if (t.leader_id) {
      hasLeader = true;
    }
    let leaderName = null;
    if (t.leader) {
      leaderName = t.leader;
    }
    let leaderIdVal = null;
    if (t.leader_id) {
      leaderIdVal = t.leader_id;
    }
    let projName = null;
    if (t.project) {
      projName = t.project;
    }
    let projIdVal = null;
    if (t.project_id) {
      projIdVal = t.project_id;
    }
    teams.push({
      id: t.id,
      name: t.name,
      project: projName,
      project_id: projIdVal,
      membersCount: mCount,
      leader: leaderName,
      leader_id: leaderIdVal,
      has_leader: hasLeader,
    });
    tIdx += 1;
  }

  const rawProjects = orgData.projects || [];
  const projects = [];
  let pIdx = 0;
  while (pIdx < rawProjects.length) {
    const p = rawProjects[pIdx];
    let used = 0;
    let usedPct = 0;
    const bInfo = budgetMap[p.id];
    if (bInfo) {
      if (bInfo.used !== undefined) {
        used = bInfo.used;
      }
      if (bInfo.used_percent !== undefined) {
        usedPct = bInfo.used_percent;
      }
    }
    let pBudget = 0;
    if (p.assigned_budget !== undefined) {
      pBudget = p.assigned_budget;
    } else if (p.budget !== undefined) {
      pBudget = p.budget;
    }
    let pTeams = [];
    if (p.assigned_teams) {
      pTeams = p.assigned_teams;
    } else if (p.teams) {
      pTeams = p.teams;
    } else {
      const allTeams = orgData.teams || [];
      let tmIdx = 0;
      while (tmIdx < allTeams.length) {
        const tm = allTeams[tmIdx];
        let pIdVal = p.project_id;
        if (pIdVal === undefined) {
          pIdVal = p.id;
        }
        if (tm.project_id === pIdVal) {
          let tName = tm.team_name;
          if (!tName) {
            tName = tm.name;
          }
          if (tName) {
            pTeams.push(tName);
          }
        }
        tmIdx += 1;
      }
    }
    projects.push({
      id: p.id,
      name: p.name,
      budget: pBudget,
      used: used,
      usedPct: usedPct,
      teams: pTeams,
    });
    pIdx += 1;
  }

  // needsAttention
  const needsAttention = [];
  let naDeptIdx = 0;
  while (naDeptIdx < departments.length) {
    const d = departments[naDeptIdx];
    if (d.head === null || d.head === undefined || d.head === '') {
      needsAttention.push({
        id: 'dept-' + d.id,
        type: 'department',
        issue: d.name + ' has no department head',
        target: d.name,
        target_id: d.id,
      });
    }
    naDeptIdx += 1;
  }

  let naTeamIdx = 0;
  while (naTeamIdx < teams.length) {
    const t = teams[naTeamIdx];
    if (!t.has_leader) {
      needsAttention.push({
        id: 'team-' + t.id,
        type: 'leader',
        issue: t.name + ' has no assigned leader',
        target: t.name,
        target_id: t.id,
      });
    }
    naTeamIdx += 1;
  }

  // projectMap = per project its team names ('Unassigned' if none)
  const projectMap = [];
  let pmIdx = 0;
  while (pmIdx < projects.length) {
    const p = projects[pmIdx];
    let teamsArr = ['Unassigned'];
    if (p.teams && p.teams.length > 0) {
      teamsArr = p.teams;
    }
    projectMap.push({
      project: p.name,
      teams: teamsArr,
    });
    pmIdx += 1;
  }

  let kpis = {
    departmentsCount: departments.length,
    teamsCount: teams.length,
    projectsCount: projects.length,
    gapsCount: needsAttention.length,
  };
  if (orgData.kpis) {
    kpis = {
      departmentsCount: orgData.kpis.departmentsCount,
      teamsCount: orgData.kpis.teamsCount,
      projectsCount: orgData.kpis.projectsCount,
      gapsCount: orgData.kpis.gapsCount,
    };
  }

  return {
    success: true,
    data: {
      kpis: kpis,
      departments: departments,
      teams: teams,
      projects: projects,
      needsAttention: needsAttention,
      projectMap: projectMap,
    },
  };
}

export async function addDepartment(name, headId) {
  let headVal = null;
  if (headId !== undefined && headId !== null && headId !== '' && headId !== 'none') {
    headVal = Number(headId);
  }
  return await apiFetch('/admin/departments', {
    method: 'POST',
    body: {
      department_name: name,
      department_head_id: headVal,
    },
  });
}

export async function updateDepartmentHead(deptId, headId) {
  let headVal = null;
  if (headId !== undefined && headId !== null && headId !== '' && headId !== 'none') {
    headVal = Number(headId);
  }
  return await apiFetch('/admin/departments/' + encodeURIComponent(deptId), {
    method: 'PATCH',
    body: {
      department_head_id: headVal,
    },
  });
}

export async function addTeam(name, projectId) {
  let projVal = null;
  if (projectId !== undefined && projectId !== null && projectId !== '' && projectId !== 'none') {
    projVal = Number(projectId);
  }
  return await apiFetch('/admin/teams', {
    method: 'POST',
    body: {
      team_name: name,
      project_id: projVal,
    },
  });
}

export async function assignLeader(teamId, leaderId) {
  let leadVal = null;
  if (leaderId !== undefined && leaderId !== null && leaderId !== '' && leaderId !== 'none') {
    leadVal = Number(leaderId);
  }
  return await apiFetch('/admin/teams/' + encodeURIComponent(teamId) + '/leader', {
    method: 'PATCH',
    body: {
      leader_id: leadVal,
    },
  });
}

export async function linkProject(teamId, projectId) {
  let projVal = null;
  if (projectId !== undefined && projectId !== null && projectId !== '' && projectId !== 'none') {
    projVal = Number(projectId);
  }
  return await apiFetch('/teams/' + encodeURIComponent(teamId) + '/project', {
    method: 'PATCH',
    body: {
      project_id: projVal,
    },
  });
}

export async function addProject(name, budget) {
  return await apiFetch('/projects', {
    method: 'POST',
    body: {
      project_name: name,
      assigned_budget: Number(budget),
    },
  });
}

export async function getPeople(params) {
  const query = new URLSearchParams();
  if (params) {
    if (params.search !== undefined && params.search !== null && params.search !== '') {
      query.set('search', params.search);
    }
    if (params.role !== undefined && params.role !== null && params.role !== '' && params.role !== 'All') {
      query.set('role', params.role);
    }
    if (params.team_id !== undefined && params.team_id !== null && params.team_id !== '' && params.team_id !== 'All') {
      query.set('team_id', params.team_id);
    }
    if (params.department_id !== undefined && params.department_id !== null && params.department_id !== '' && params.department_id !== 'All') {
      query.set('department_id', params.department_id);
    }
    if (params.status !== undefined && params.status !== null && params.status !== '' && params.status !== 'All') {
      query.set('status', params.status);
    }
    if (params.page !== undefined && params.page !== null && params.page !== '') {
      query.set('page', params.page);
    }
    if (params.limit !== undefined && params.limit !== null && params.limit !== '') {
      query.set('limit', params.limit);
    }
  }
  const queryString = query.toString();
  let url = '/admin/people';
  if (queryString) {
    url = '/admin/people?' + queryString;
  }
  const res = await apiFetch(url);
  if (!res || !res.data) {
    return res;
  }

  let rawPeople = [];
  if (Array.isArray(res.data)) {
    rawPeople = res.data;
  } else if (Array.isArray(res.data.people)) {
    rawPeople = res.data.people;
  }

  const pagination = res.data.pagination || {};
  let curPage = 1;
  if (pagination.page !== undefined) {
    curPage = pagination.page;
  }
  let limit = 25;
  if (pagination.limit !== undefined) {
    limit = pagination.limit;
  }
  let total = rawPeople.length;
  if (pagination.total !== undefined) {
    total = pagination.total;
  }
  let totalPages = 1;
  if (pagination.totalPages !== undefined) {
    totalPages = pagination.totalPages;
  }

  const people = [];
  let i = 0;
  while (i < rawPeople.length) {
    const r = rawPeople[i];
    let isProtected = false;
    if (r.is_admin) {
      isProtected = true;
    } else if (r.role === 'admin_manager') {
      isProtected = true;
    } else if (r.isProtected) {
      isProtected = true;
    }
    let pName = '';
    if (r.full_name) {
      pName = r.full_name;
    } else if (r.name) {
      pName = r.name;
    }
    let pStatus = 'active';
    if (r.employment_status) {
      pStatus = r.employment_status;
    } else if (r.status) {
      pStatus = r.status;
    }
    let pJoined = '';
    if (r.date_of_joining) {
      pJoined = r.date_of_joining;
    } else if (r.joined) {
      pJoined = r.joined;
    }
    let pTeam = null;
    if (r.team_name) {
      pTeam = r.team_name;
    } else if (r.team) {
      pTeam = r.team;
    }
    let pDept = null;
    if (r.department_name) {
      pDept = r.department_name;
    } else if (r.department) {
      pDept = r.department;
    }
    let pDesignation = null;
    if (r.designation) {
      pDesignation = r.designation;
    }
    people.push({
      id: r.employee_id || r.id,
      user_id: r.user_id,
      name: pName,
      email: r.email,
      role: r.role,
      team_id: r.team_id,
      team: pTeam,
      department_id: r.department_id,
      department: pDept,
      status: pStatus,
      joined: pJoined,
      designation: pDesignation,
      isProtected: isProtected,
    });
    i += 1;
  }

  return {
    success: true,
    data: {
      people: people,
      total: total,
      page: curPage,
      limit: limit,
      totalPages: totalPages,
    },
  };
}

export async function createPerson(payload) {
  let teamVal = null;
  if (payload.team_id !== undefined && payload.team_id !== null && payload.team_id !== '' && payload.team_id !== 'none') {
    teamVal = Number(payload.team_id);
  }
  let deptVal = null;
  if (payload.department_id !== undefined && payload.department_id !== null && payload.department_id !== '' && payload.department_id !== 'none') {
    deptVal = Number(payload.department_id);
  }
  let nameVal = '';
  if (payload.full_name) {
    nameVal = payload.full_name;
  } else if (payload.name) {
    nameVal = payload.name;
  }
  let designationVal = null;
  if (payload.designation) {
    designationVal = payload.designation;
  }
  return await apiFetch('/admin/people', {
    method: 'POST',
    body: {
      full_name: nameVal,
      email: payload.email,
      role: payload.role,
      team_id: teamVal,
      department_id: deptVal,
      designation: designationVal,
      temp_password: payload.temp_password,
    },
  });
}

export async function movePerson(id, updates) {
  let teamVal = null;
  if (updates && updates.team_id !== undefined && updates.team_id !== null && updates.team_id !== '' && updates.team_id !== 'none') {
    teamVal = Number(updates.team_id);
  }
  let deptVal = null;
  if (updates && updates.department_id !== undefined && updates.department_id !== null && updates.department_id !== '' && updates.department_id !== 'none') {
    deptVal = Number(updates.department_id);
  }
  return await apiFetch('/admin/people/' + encodeURIComponent(id) + '/move', {
    method: 'PATCH',
    body: {
      team_id: teamVal,
      department_id: deptVal,
    },
  });
}

export async function changePersonRole(id, role) {
  return await apiFetch('/admin/people/' + encodeURIComponent(id) + '/role', {
    method: 'PATCH',
    body: {
      role: role,
    },
  });
}

export async function resetPersonPassword(id, temp_password) {
  return await apiFetch('/admin/people/' + encodeURIComponent(id) + '/reset-password', {
    method: 'POST',
    body: {
      temp_password: temp_password,
    },
  });
}

export async function togglePersonStatus(id, employment_status) {
  return await apiFetch('/admin/people/' + encodeURIComponent(id) + '/status', {
    method: 'PATCH',
    body: {
      employment_status: employment_status,
    },
  });
}

export async function getAnalyticsData(month, year) {
  let url = '/admin/analytics';
  const params = [];
  if (month !== undefined && month !== null && month !== '') {
    params.push('month=' + encodeURIComponent(month));
  }
  if (year !== undefined && year !== null && year !== '') {
    params.push('year=' + encodeURIComponent(year));
  }
  if (params.length > 0) {
    url = url + '?' + params.join('&');
  }

  const res = await apiFetch(url);
  if (!res || !res.data) {
    let errMessage = 'Failed to load analytics data';
    if (res && res.message) {
      errMessage = res.message;
    }
    return {
      success: false,
      data: null,
      message: errMessage
    };
  }

  const raw = res.data;

  // 1. movingAverageForecast: map forecast_series + forecast next month bar
  const movingAverageForecast = [];
  let fsi = 0;
  const series = raw.forecast_series || [];
  while (fsi < series.length) {
    const item = series[fsi];
    let mName = String(item.month);
    if (item.month >= 1 && item.month <= 12) {
      mName = MONTH_SHORT[item.month - 1];
    }
    movingAverageForecast.push({
      month: mName,
      monthNum: item.month,
      year: item.year,
      actual: item.gross_total,
      ma: item.ma3,
      isForecast: false
    });
    fsi += 1;
  }

  // Next month forecast bar
  let nextMonthName = 'Next';
  let forecastGross = 0;
  if (raw.forecast) {
    forecastGross = raw.forecast.estimated_gross || 0;
  }
  if (series.length > 0) {
    const lastItem = series[series.length - 1];
    let nextM = lastItem.month + 1;
    let nextY = lastItem.year;
    if (nextM > 12) {
      nextM = 1;
      nextY += 1;
    }
    if (nextM >= 1 && nextM <= 12) {
      nextMonthName = MONTH_SHORT[nextM - 1];
    }
  }

  movingAverageForecast.push({
    month: nextMonthName + ' (Fcast)',
    forecast: forecastGross,
    actual: null,
    ma: forecastGross,
    isForecast: true
  });

  // 2. budgetRunway: map budget_runway
  const budgetRunway = [];
  let bri = 0;
  const rawRunway = raw.budget_runway || [];
  while (bri < rawRunway.length) {
    const item = rawRunway[bri];
    budgetRunway.push({
      project_id: item.project_id,
      project: item.project_name,
      burnRate: item.monthly_burn,
      runwayMonths: item.runway_months,
      remaining: item.remaining,
      assigned_budget: item.assigned_budget,
      used: item.used,
      risk: item.risk
    });
    bri += 1;
  }

  // 3. whatIfTeams: map what_if_teams
  const whatIfTeams = [];
  let wti = 0;
  const rawWhatIf = raw.what_if_teams || [];
  while (wti < rawWhatIf.length) {
    const item = rawWhatIf[wti];
    whatIfTeams.push({
      id: item.team_id,
      name: item.team_name,
      baseMonthly: item.base_monthly
    });
    wti += 1;
  }

  // 4. attendanceTrend: map attendance_trend
  const attendanceTrend = [];
  let ati = 0;
  const rawTrend = raw.attendance_trend || [];
  while (ati < rawTrend.length) {
    const item = rawTrend[ati];
    attendanceTrend.push({
      week: item.week_start,
      week_start: item.week_start,
      presentPct: item.present_percent,
      present_percent: item.present_percent,
      counted_days: item.counted_days
    });
    ati += 1;
  }

  // 5. costByDepartment: map cost_by_department
  const costByDepartment = [];
  let cdi = 0;
  const rawDept = raw.cost_by_department || [];
  while (cdi < rawDept.length) {
    const item = rawDept[cdi];
    costByDepartment.push({
      department_id: item.department_id,
      department: item.department_name,
      cost: item.gross,
      previous_gross: item.previous_gross,
      changePct: item.change_percent,
      change_percent: item.change_percent
    });
    cdi += 1;
  }

  // 6. leaveByType: map leave_by_type
  const leaveByType = [];
  let lti = 0;
  const rawLeave = raw.leave_by_type || [];
  while (lti < rawLeave.length) {
    const item = rawLeave[lti];
    let typeName = item.leave_type;
    if (typeName && typeof typeName === 'string') {
      typeName = typeName.charAt(0).toUpperCase() + typeName.slice(1);
    }
    leaveByType.push({
      type: typeName,
      raw_type: item.leave_type,
      days: item.days,
      requests: item.requests
    });
    lti += 1;
  }

  // 7. costByProjectVsBudget: map cost_vs_budget
  const costByProjectVsBudget = [];
  let cbi = 0;
  const rawCostBudget = raw.cost_vs_budget || [];
  while (cbi < rawCostBudget.length) {
    const item = rawCostBudget[cbi];
    costByProjectVsBudget.push({
      project_id: item.project_id,
      project: item.project_name,
      budget: item.assigned_budget,
      used: item.used,
      used_percent: item.used_percent
    });
    cbi += 1;
  }

  // 8. attendanceByTeam: map attendance_by_team
  const attendanceByTeam = [];
  let abi = 0;
  const rawAttTeam = raw.attendance_by_team || [];
  while (abi < rawAttTeam.length) {
    const item = rawAttTeam[abi];
    attendanceByTeam.push({
      team_id: item.team_id,
      team: item.team_name,
      rate: item.present_percent,
      present_percent: item.present_percent,
      counted_days: item.counted_days
    });
    abi += 1;
  }

  return {
    success: true,
    data: {
      raw: raw,
      month: raw.month,
      year: raw.year,
      forecast: raw.forecast,
      forecast_series: raw.forecast_series,
      movingAverageForecast: movingAverageForecast,
      budgetRunway: budgetRunway,
      whatIfTeams: whatIfTeams,
      attendanceTrend: attendanceTrend,
      costByDepartment: costByDepartment,
      leaveByType: leaveByType,
      costByProjectVsBudget: costByProjectVsBudget,
      attendanceByTeam: attendanceByTeam,
      nextMonthName: nextMonthName,
      projectedGross: forecastGross
    }
  };
}

function humanizeAction(action) {
  if (!action) {
    return '';
  }
  const labelMap = {
    department_created: 'Department Created',
    department_name: 'Department Name Updated',
    department_head: 'Department Head Updated',
    team_created: 'Team Created',
    team_leader: 'Team Leader Updated',
    user_created: 'Account Created',
    role: 'Role Changed',
    employment_status: 'Status Changed',
    team_id: 'Team Reassigned',
    department_id: 'Department Reassigned',
    password_reset: 'Password Reset',
    project_created: 'Project Created',
    project_name: 'Project Name Updated',
    assigned_budget: 'Project Budget Updated',
    team_project: 'Project Linked',
    attendance_correction: 'Attendance Correction',
    salary_structure_created: 'Salary Configured',
    payroll_pending: 'Payroll Pending',
    payroll_processed: 'Payroll Processed',
    payroll_paid: 'Payroll Paid',
    payroll_recalculation: 'Payroll Recalculated',
    anomaly_pending: 'Anomaly Pending',
    anomaly_approved: 'Anomaly Approved',
    anomaly_rejected: 'Anomaly Rejected',
    anomaly_dismissed: 'Anomaly Dismissed',
    anomaly_decision: 'Anomaly Decided',
  };
  if (labelMap[action]) {
    return labelMap[action];
  }
  const words = action.split('_');
  const capWords = [];
  let i = 0;
  while (i < words.length) {
    const w = words[i];
    if (w.length > 0) {
      capWords.push(w.charAt(0).toUpperCase() + w.slice(1));
    }
    i += 1;
  }
  return capWords.join(' ');
}

export async function getAuditLogs(params) {
  const query = new URLSearchParams();
  if (params) {
    if (params.page !== undefined && params.page !== null && params.page !== '') {
      query.set('page', params.page);
    }
    if (params.limit !== undefined && params.limit !== null && params.limit !== '') {
      query.set('limit', params.limit);
    }
    if (params.from !== undefined && params.from !== null && params.from !== '') {
      query.set('from', params.from);
    }
    if (params.to !== undefined && params.to !== null && params.to !== '') {
      query.set('to', params.to);
    }
    if (params.source !== undefined && params.source !== null && params.source !== '') {
      query.set('source', params.source);
    }
    if (params.search !== undefined && params.search !== null && params.search !== '') {
      query.set('search', params.search);
    }
  }
  const queryString = query.toString();
  let url = '/admin/audit';
  if (queryString) {
    url = '/admin/audit?' + queryString;
  }
  const res = await apiFetch(url);
  if (!res || !res.data) {
    return res;
  }

  let rawRows = [];
  if (Array.isArray(res.data)) {
    rawRows = res.data;
  } else if (Array.isArray(res.data.rows)) {
    rawRows = res.data.rows;
  }

  const pagination = res.data.pagination || {};
  let curPage = 1;
  if (pagination.page !== undefined) {
    curPage = pagination.page;
  }
  let limit = 25;
  if (pagination.limit !== undefined) {
    limit = pagination.limit;
  }
  let total = rawRows.length;
  if (pagination.total !== undefined) {
    total = pagination.total;
  }
  let totalPages = 1;
  if (pagination.totalPages !== undefined) {
    totalPages = pagination.totalPages;
  }

  const rows = [];
  let i = 0;
  while (i < rawRows.length) {
    const r = rawRows[i];
    rows.push({
      key: String(curPage) + '-' + String(i),
      when: r.when,
      source: r.source,
      action: humanizeAction(r.action),
      rawAction: r.action,
      who: r.actor_name,
      actorRole: r.actor_role,
      subject: r.subject_employee_name,
      detail: r.detail,
    });
    i += 1;
  }

  return {
    success: true,
    data: {
      rows: rows,
      logs: rows,
      total: total,
      page: curPage,
      limit: limit,
      totalPages: totalPages,
    },
  };
}

export async function exportAuditCsv(params) {
  const query = new URLSearchParams();
  if (params) {
    if (params.from !== undefined && params.from !== null && params.from !== '') {
      query.set('from', params.from);
    }
    if (params.to !== undefined && params.to !== null && params.to !== '') {
      query.set('to', params.to);
    }
    if (params.source !== undefined && params.source !== null && params.source !== '') {
      query.set('source', params.source);
    }
    if (params.search !== undefined && params.search !== null && params.search !== '') {
      query.set('search', params.search);
    }
  }
  const queryString = query.toString();
  let url = BASE_URL.replace(/\/+$/, '') + '/admin/audit/export';
  if (queryString) {
    url = url + '?' + queryString;
  }
  const headers = {};
  const token = localStorage.getItem('token');
  if (token) {
    headers['Authorization'] = 'Bearer ' + token;
  }
  const response = await fetch(url, { headers: headers });
  if (!response.ok) {
    let errMsg = 'Export failed';
    try {
      const errJson = await response.json();
      if (errJson) {
        if (errJson.message) {
          errMsg = errJson.message;
        } else if (errJson.error) {
          errMsg = errJson.error;
        }
      }
    } catch (e) {
      // ignore
    }
    throw new Error(errMsg);
  }
  const blob = await response.blob();
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = 'audit_log_' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(downloadUrl);
  return { success: true };
}

export async function getAdminProfile() {
  return await apiFetch('/employees/me');
}

export async function getTeamDetail(teamId) {
  const [orgRes, peopleRes, summaryRes] = await Promise.all([
    apiFetch('/admin/organization'),
    apiFetch('/admin/people?team_id=' + encodeURIComponent(teamId) + '&limit=100'),
    apiFetch('/projects/team-summary?team_id=' + encodeURIComponent(teamId)).catch(function (err) {
      return { success: false, error: err };
    }),
  ]);

  let orgData = {};
  if (orgRes && orgRes.data) {
    orgData = orgRes.data;
  }

  const rawTeams = orgData.teams || [];
  let targetTeam = null;
  let tIdx = 0;
  while (tIdx < rawTeams.length) {
    const tm = rawTeams[tIdx];
    if (String(tm.id) === String(teamId)) {
      targetTeam = tm;
    }
    tIdx += 1;
  }

  if (!targetTeam) {
    return {
      success: false,
      message: 'Team not found',
    };
  }

  let rawPeople = [];
  if (peopleRes && peopleRes.data) {
    if (Array.isArray(peopleRes.data)) {
      rawPeople = peopleRes.data;
    } else if (Array.isArray(peopleRes.data.people)) {
      rawPeople = peopleRes.data.people;
    }
  }

  let leaderEmail = null;
  const members = [];
  let mIdx = 0;
  while (mIdx < rawPeople.length) {
    const p = rawPeople[mIdx];
    const pEmpId = p.employee_id || p.id;
    let roleLabel = p.role || 'employee';
    if (targetTeam.leader_id && String(pEmpId) === String(targetTeam.leader_id)) {
      roleLabel = 'Team Leader';
      leaderEmail = p.email;
    }
    let pName = '';
    if (p.full_name) {
      pName = p.full_name;
    } else if (p.name) {
      pName = p.name;
    }
    let pStatus = 'active';
    if (p.employment_status) {
      pStatus = p.employment_status;
    } else if (p.status) {
      pStatus = p.status;
    }
    let pDesignation = null;
    if (p.designation) {
      pDesignation = p.designation;
    }
    members.push({
      id: pEmpId,
      name: pName,
      role: roleLabel,
      designation: pDesignation,
      status: pStatus,
    });
    mIdx += 1;
  }

  // Summary and Project
  let project = null;
  let projectId = null;
  let projectBudget = 0;
  let teamSpend = 0;
  let latestMonthLabel = 'N/A';
  let monthlyPayroll = 0;
  let projectTeamCount = 0;

  if (targetTeam.project_id && summaryRes && summaryRes.success && summaryRes.data) {
    const sData = summaryRes.data;
    if (sData.project_name) {
      project = sData.project_name;
    } else if (targetTeam.project) {
      project = targetTeam.project;
    }
    if (sData.project_id) {
      projectId = sData.project_id;
    } else if (targetTeam.project_id) {
      projectId = targetTeam.project_id;
    }
    if (sData.assigned_budget !== undefined) {
      projectBudget = sData.assigned_budget;
    }
    if (sData.used !== undefined) {
      teamSpend = sData.used;
    }
    if (sData.latest_month && sData.latest_month.month && sData.latest_month.year) {
      const mNum = sData.latest_month.month;
      const yr = sData.latest_month.year;
      latestMonthLabel = MONTH_SHORT[mNum - 1] + ' ' + yr;
      if (sData.latest_month.gross_total !== undefined) {
        monthlyPayroll = sData.latest_month.gross_total;
      }
    }
  }

  if (targetTeam.project_id) {
    const rawProjects = orgData.projects || [];
    let pIdx = 0;
    while (pIdx < rawProjects.length) {
      const pr = rawProjects[pIdx];
      if (String(pr.id) === String(targetTeam.project_id)) {
        if (pr.assigned_teams) {
          projectTeamCount = pr.assigned_teams.length;
        } else if (pr.teams) {
          projectTeamCount = pr.teams.length;
        }
      }
      pIdx += 1;
    }
  }

  let leaderName = 'Unassigned';
  if (targetTeam.leader) {
    leaderName = targetTeam.leader;
  }

  const detail = {
    teamId: targetTeam.id,
    teamName: targetTeam.name,
    project: project,
    projectId: projectId,
    leader: leaderName,
    leaderEmail: leaderEmail,
    membersCount: members.length,
    latestMonthLabel: latestMonthLabel,
    monthlyPayroll: monthlyPayroll,
    teamSpend: teamSpend,
    projectBudget: projectBudget,
    projectTeamCount: projectTeamCount,
    members: members,
  };

  return {
    success: true,
    data: detail,
  };
}

export async function getPayslipDirectory(params) {
  const query = new URLSearchParams();
  if (params) {
    if (params.month !== undefined && params.month !== null && params.month !== '') {
      query.set('month', params.month);
    }
    if (params.year !== undefined && params.year !== null && params.year !== '') {
      query.set('year', params.year);
    }
    if (params.team_id !== undefined && params.team_id !== null && params.team_id !== '') {
      query.set('team_id', params.team_id);
    }
    if (params.department_id !== undefined && params.department_id !== null && params.department_id !== '') {
      query.set('department_id', params.department_id);
    }
    if (params.search !== undefined && params.search !== null && params.search !== '') {
      query.set('search', params.search);
    }
    if (params.payment_state !== undefined && params.payment_state !== null && params.payment_state !== '') {
      query.set('payment_state', params.payment_state);
    }
    if (params.page !== undefined && params.page !== null && params.page !== '') {
      query.set('page', params.page);
    }
    if (params.limit !== undefined && params.limit !== null && params.limit !== '') {
      query.set('limit', params.limit);
    }
  }
  const queryString = query.toString();
  let url = '/payroll';
  if (queryString) {
    url = '/payroll?' + queryString;
  }
  return await apiFetch(url);
}

export async function getEmployeePayrollHistory(employeeId) {
  let url = '/payroll';
  if (employeeId !== undefined && employeeId !== null && employeeId !== '') {
    url = '/payroll?employee_id=' + encodeURIComponent(employeeId);
  }
  return await apiFetch(url);
}

export async function getTeams() {
  return await apiFetch('/teams');
}
