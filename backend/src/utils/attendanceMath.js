/**
 * Shared helper for Attendance percentage calculations.
 *
 * Formula:
 * attendance % = (present + 0.5 * half_day) / (present + half_day + absent) * 100
 * Approved leave days and not-marked days are NOT in the denominator.
 * Returns defaultOnZero (0 or null) when denominator is 0.
 *
 * Strictly NO ternary operators.
 */

function calculateAttendancePercentage(present, halfDay, absent, defaultOnZero = 0) {
  const p = Number(present) || 0;
  const h = Number(halfDay) || 0;
  const a = Number(absent) || 0;
  const denominator = p + h + a;
  if (denominator <= 0) {
    return defaultOnZero;
  }
  const numerator = p + (0.5 * h);
  const percentage = (numerator / denominator) * 100;
  return Math.round(percentage * 10) / 10;
}

module.exports = {
  calculateAttendancePercentage
};
