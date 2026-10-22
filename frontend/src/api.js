const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

/**
 * Central fetch wrapper for the payroll API.
 * - Resolves relative URL against VITE_API_URL
 * - Automatically attaches Authorization: Bearer <token>
 * - On 401 (except from /auth/login), clears storage and redirects to /login
 * - Throws an Error with the backend's message on non-OK responses
 */
export async function apiFetch(endpoint, options = {}) {
  const cleanEndpoint = endpoint.replace(/^\/+/, '').replace(/^api\//, '');
  const url = endpoint.startsWith('http')
    ? endpoint
    : `${BASE_URL.replace(/\/+$/, '')}/${cleanEndpoint}`;

  const headers = { ...options.headers };
  const token = localStorage.getItem('token');
  if (token && !headers['Authorization'] && !headers['authorization']) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let body = options.body;
  if (body && typeof body === 'object' && !(body instanceof FormData)) {
    body = JSON.stringify(body);
    if (!headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = 'application/json';
    }
  }

  const response = await fetch(url, {
    ...options,
    headers,
    body,
  });

  let data = null;
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    try {
      data = await response.text();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const isAuthCall = endpoint.includes('/auth/');
    if (response.status === 401 && !isAuthCall) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }

    const message =
      (typeof data === 'object' && data !== null && (data.message || data.error)) ||
      (typeof data === 'string' && data) ||
      `HTTP error ${response.status}: ${response.statusText}`;

    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export default apiFetch;
