import { apiFetch } from '../../api';

/**
 * API helpers for Employee attendance and corrections.
 * Strictly uses if-else without ternary operators.
 */

export async function checkOutAttendance() {
  return await apiFetch('/attendance/checkout', { method: 'PATCH' });
}

export async function loginAttendance() {
  return await apiFetch('/attendance/login', { method: 'POST' });
}

export async function getTodayAttendance() {
  return await apiFetch('/attendance/today');
}

export async function getAttendanceMonth(month, year) {
  let query = '/attendance';
  if (month && year) {
    query = '/attendance?month=' + encodeURIComponent(month) + '&year=' + encodeURIComponent(year);
  } else if (month) {
    query = '/attendance?month=' + encodeURIComponent(month);
  } else if (year) {
    query = '/attendance?year=' + encodeURIComponent(year);
  }
  return await apiFetch(query);
}

export async function createCorrectionRequest(data) {
  return await apiFetch('/attendance/corrections', {
    method: 'POST',
    body: data,
  });
}

export async function getMyCorrectionRequests() {
  return await apiFetch('/attendance/corrections/mine');
}
