const ALLOWED_LEAVE_TYPES = ['casual', 'sick'];

function parseDateParts(dateStr) {
  let str = '';
  if (dateStr instanceof Date) {
    str = dateStr.toISOString().slice(0, 10);
  } else {
    str = String(dateStr).slice(0, 10);
  }
  const parts = str.split('-');
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  return { year: y, month: m, day: d, dateStr: str };
}

function calculateWorkingDays(startDateInput, endDateInput, dayType, targetYear) {
  const startParts = parseDateParts(startDateInput);
  const endParts = parseDateParts(endDateInput);

  if (dayType === 'half') {
    if (targetYear !== undefined && targetYear !== null) {
      if (startParts.year !== targetYear) {
        return 0;
      }
    }
    const d = new Date(startParts.year, startParts.month - 1, startParts.day);
    const dow = d.getDay();
    if (dow === 0 || dow === 6) {
      return 0;
    }
    return 0.5;
  }

  let cur = new Date(startParts.year, startParts.month - 1, startParts.day);
  const end = new Date(endParts.year, endParts.month - 1, endParts.day);
  let count = 0;

  while (cur <= end) {
    let matchesYear = true;
    if (targetYear !== undefined && targetYear !== null) {
      if (cur.getFullYear() !== targetYear) {
        matchesYear = false;
      }
    }

    if (matchesYear) {
      const dow = cur.getDay();
      if (dow !== 0 && dow !== 6) {
        count += 1;
      }
    }
    cur.setDate(cur.getDate() + 1);
  }

  return count;
}

async function getLeaveBalanceSummary(dbOrConn, employeeId, year) {
  let targetYear = year;
  if (!targetYear) {
    const [curYearRows] = await dbOrConn.query('SELECT YEAR(CURDATE()) AS current_year');
    targetYear = curYearRows[0].current_year;
  }

  const [balRows] = await dbOrConn.query(
    `SELECT total_days FROM LeaveBalance WHERE employee_id = ? AND year = ?`,
    [employeeId, targetYear]
  );
  let totalDays = 12;
  if (balRows.length > 0) {
    totalDays = Number(balRows[0].total_days);
  }

  const [existingLeaves] = await dbOrConn.query(
    `SELECT start_date, end_date, day_type, status
     FROM Leave_Request
     WHERE employee_id = ?
       AND status IN ('approved', 'pending')
       AND (YEAR(start_date) = ? OR YEAR(end_date) = ?)`,
    [employeeId, targetYear, targetYear]
  );

  let usedDays = 0;
  let pendingDays = 0;
  for (let i = 0; i < existingLeaves.length; i++) {
    const el = existingLeaves[i];
    const elDays = calculateWorkingDays(el.start_date, el.end_date, el.day_type, targetYear);
    if (el.status === 'approved') {
      usedDays += elDays;
    } else if (el.status === 'pending') {
      pendingDays += elDays;
    }
  }

  const remainingDays = Number((totalDays - usedDays - pendingDays).toFixed(1));

  return {
    year: targetYear,
    total: totalDays,
    used: usedDays,
    pending: pendingDays,
    remaining: remainingDays
  };
}

module.exports = {
  ALLOWED_LEAVE_TYPES,
  parseDateParts,
  calculateWorkingDays,
  getLeaveBalanceSummary
};
