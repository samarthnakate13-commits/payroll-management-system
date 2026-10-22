/**
 * Format number as Indian Rupees: ₹ 56,133
 */
export function formatINR(amount) {
  if (amount === null || amount === undefined || isNaN(Number(amount))) {
    return '₹ 0';
  }
  const num = Math.round(Number(amount));
  return `₹ ${num.toLocaleString('en-IN')}`;
}

/**
 * Format DATE 'YYYY-MM-DD' without local time shift
 */
export function formatDate(dateStr, format = 'medium') {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = parseInt(parts[0], 10);
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fullMonths = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // Construct pure UTC date to get weekday reliably
  const d = new Date(Date.UTC(year, monthIdx, day));
  const weekday = daysOfWeek[d.getUTCDay()];

  if (format === 'full') {
    return `${weekday}, ${day} ${fullMonths[monthIdx]} ${year}`;
  }
  if (format === 'monthYear') {
    return `${fullMonths[monthIdx]} ${year}`;
  }
  if (format === 'shortMonthYear') {
    return `${months[monthIdx]} ${year}`;
  }
  // Default: '14 Sep 2026'
  return `${day} ${months[monthIdx]} ${year}`;
}

/**
 * Format month number (1-12) and year as "Nov 2026"
 */
export function formatMonthYear(month, year) {
  if (!month || !year) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mIdx = Number(month) - 1;
  const mName = months[mIdx] || String(month);
  return `${mName} ${year}`;
}

/**
 * Format date range: e.g. "8 Oct – 9 Oct 2026" or "14 Sep – 14 Sep 2026"
 */
export function formatDateRange(startStr, endStr) {
  if (!startStr) return '';
  if (!endStr || startStr === endStr) {
    return formatDate(startStr);
  }
  const sParts = startStr.split('-');
  const eParts = endStr.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const sDay = parseInt(sParts[2], 10);
  const sMon = months[parseInt(sParts[1], 10) - 1];
  const sYear = sParts[0];

  const eDay = parseInt(eParts[2], 10);
  const eMon = months[parseInt(eParts[1], 10) - 1];
  const eYear = eParts[0];

  if (sYear === eYear) {
    return `${sDay} ${sMon} – ${eDay} ${eMon} ${eYear}`;
  }
  return `${sDay} ${sMon} ${sYear} – ${eDay} ${eMon} ${eYear}`;
}

/**
 * Format time from ISO string: e.g. "09:30 AM"
 */
export function formatTime(isoString) {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  } catch {
    return '';
  }
}

/**
 * Format compact money for Indian chart axes:
 * under 1,000 as is ("0", "500")
 * thousands as "50K"
 * lakhs as "2 L" or "2.5 L"
 * crores as "1 Cr" or "2.5 Cr"
 */
export function formatCompactINR(amount) {
  if (amount === null || amount === undefined || isNaN(Number(amount))) {
    return '0';
  }
  const val = Number(amount);
  if (val === 0) return '0';
  if (val < 0) return `-${formatCompactINR(Math.abs(val))}`;

  if (val < 1000) {
    return `${Math.round(val)}`;
  }
  if (val < 100000) {
    const thousands = val / 1000;
    const formatted = thousands % 1 === 0 ? thousands.toString() : thousands.toFixed(1).replace(/\.0$/, '');
    return `${formatted}K`;
  }
  if (val < 10000000) {
    const lakhs = val / 100000;
    const formatted = lakhs % 1 === 0 ? lakhs.toString() : lakhs.toFixed(1).replace(/\.0$/, '');
    return `${formatted} L`;
  }
  const crores = val / 10000000;
  const formatted = crores % 1 === 0 ? crores.toString() : crores.toFixed(1).replace(/\.0$/, '');
  return `${formatted} Cr`;
}

/**
 * Compute "nice" tick values for chart Y-axis:
 * Starts at 0. Rounds the max up to 1, 2, 2.5, 5, or 10 times a power of ten.
 * Produces 4 to 5 intervals (with horizontal gridlines).
 * Ensures top tick is strictly above the largest monthly value (or equal if exact round max).
 * Returns { niceMax, step, ticks }.
 */
export function getNiceTicks(maxValue, targetCount = 4) {
  const val = Number(maxValue);
  if (!val || val <= 0 || isNaN(val)) {
    return {
      niceMax: 100000,
      step: 25000,
      ticks: [0, 25000, 50000, 75000, 100000],
    };
  }

  const power = Math.floor(Math.log10(val));
  const magnitude = 10 ** power;
  const normalized = val / magnitude;

  // Round normalized value up to 1, 2, 2.5, 5, or 10
  const niceMultipliers = [1, 2, 2.5, 5, 10];
  let niceFraction = niceMultipliers.find((m) => m >= normalized);

  if (!niceFraction) {
    niceFraction = 10;
  }

  // If niceMax is exactly equal to maxValue, bump up to next multiplier so top tick is above
  let niceMax = niceFraction * magnitude;
  if (niceMax <= val) {
    const nextIdx = niceMultipliers.indexOf(niceFraction) + 1;
    if (nextIdx < niceMultipliers.length) {
      niceFraction = niceMultipliers[nextIdx];
      niceMax = niceFraction * magnitude;
    } else {
      niceFraction = 2;
      niceMax = 2 * (10 ** (power + 1));
    }
  }

  // Choose clean step for 4 to 5 divisions
  let step;
  if (niceFraction === 1) {
    step = 0.25 * magnitude; // 4 divisions
  } else if (niceFraction === 2) {
    step = 0.5 * magnitude; // 4 divisions
  } else if (niceFraction === 2.5) {
    step = 0.5 * magnitude; // 5 divisions
  } else if (niceFraction === 5) {
    step = 1.0 * magnitude; // 5 divisions
  } else {
    step = 2.0 * magnitude; // 5 divisions (for 10 * magnitude)
  }

  const ticks = [];
  for (let t = 0; t <= niceMax + step * 0.001; t += step) {
    ticks.push(Math.round(t));
  }

  return { niceMax, step, ticks };
}

