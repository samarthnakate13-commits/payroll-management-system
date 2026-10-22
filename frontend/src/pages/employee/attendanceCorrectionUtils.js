/**
 * Attendance Correction Utility Functions
 * Strictly uses if-else without ternary operators.
 */

/**
 * Checks whether an attendance date is eligible for a correction request.
 * 
 * Rules:
 * - date must be today or earlier
 * - date must be in the CURRENT calendar month
 * - date must not be a weekend (Saturday or Sunday)
 * - date must not already have a pending correction request
 * - tile must be 'absent', 'half-day', or a past working day with no record / 'not_marked'
 * - Never allowed for 'present', 'leave', 'logged_in', weekends, or future dates.
 *
 * @param {string} dateString 'YYYY-MM-DD'
 * @param {object|null} record Attendance record from month data
 * @param {Set|Array} pendingDates Collection of date strings with pending requests
 * @returns {boolean}
 */
export function isCorrectable(dateString, record, pendingDates) {
  if (!dateString) {
    return false;
  }

  const parts = String(dateString).split('-');
  if (parts.length !== 3) {
    return false;
  }

  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (isNaN(y) || isNaN(m) || isNaN(d)) {
    return false;
  }

  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const curDay = now.getDate();

  // Must be in the current calendar month
  if (y !== curYear || m !== curMonth) {
    return false;
  }

  // Must be today or earlier
  const todayStr = `${curYear}-${String(curMonth).padStart(2, '0')}-${String(curDay).padStart(2, '0')}`;
  if (dateString > todayStr) {
    return false;
  }

  // Must not be a weekend (0 = Sunday, 6 = Saturday)
  const dateObj = new Date(y, m - 1, d);
  const dayOfWeek = dateObj.getDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return false;
  }

  // Must not have a pending request
  if (pendingDates) {
    if (Array.isArray(pendingDates)) {
      if (pendingDates.indexOf(dateString) !== -1) {
        return false;
      }
    } else if (typeof pendingDates.has === 'function') {
      if (pendingDates.has(dateString)) {
        return false;
      }
    }
  }

  // Check attendance record
  if (!record) {
    return true;
  }

  if (record.status === 'present') {
    return false;
  }
  if (record.status === 'leave') {
    return false;
  }
  if (record.status === 'logged_in') {
    return false;
  }
  if (record.status === 'absent' || record.status === 'half-day' || record.status === 'not_marked') {
    return true;
  }

  return false;
}

/**
 * Checks whether an attendance tile displays the corner marker and tooltip line.
 * True ONLY for 'absent' and 'half-day' tiles.
 *
 * @param {string} dateString
 * @param {object|null} record
 * @param {Set|Array} pendingDates
 * @returns {boolean}
 */
export function showsMarker(dateString, record, pendingDates) {
  if (!isCorrectable(dateString, record, pendingDates)) {
    return false;
  }

  if (!record) {
    return false;
  }

  if (record.status === 'absent' || record.status === 'half-day') {
    return true;
  }

  return false;
}

/**
 * Returns available requested_status options based on existing record.
 * 'absent' or not marked -> Present or Half-day
 * 'half-day' -> Present only
 *
 * @param {object|null} record
 * @returns {Array<{value: string, label: string}>}
 */
export function getRequestedStatusOptions(record) {
  if (record) {
    if (record.status === 'half-day') {
      return [
        { value: 'present', label: 'Present' }
      ];
    }
  }
  return [
    { value: 'present', label: 'Present' },
    { value: 'half-day', label: 'Half-day' }
  ];
}
