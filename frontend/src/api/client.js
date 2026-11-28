/**
 * Secure API Client
 * - Uses HttpOnly cookies (credentials: 'include') — NEVER stores JWT in localStorage
 * - Automatically attaches X-CSRF-Token header from XSRF-TOKEN cookie
 * - Silently refreshes expired Access Token via /api/auth/refresh (Rotation)
 */

const API_BASE = import.meta.env.VITE_API_URL || '/api';

let csrfPromise = null;
let refreshPromise = null;

function readCookie(name) {
  const match = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

export async function ensureCsrfToken() {
  const existing = readCookie('XSRF-TOKEN');
  if (existing) return existing;

  if (!csrfPromise) {
    csrfPromise = fetch(`${API_BASE}/auth/csrf-token`, {
      method: 'GET',
      credentials: 'include',
    })
      .then((res) => res.json())
      .then((data) => data.csrfToken || readCookie('XSRF-TOKEN'))
      .finally(() => {
        csrfPromise = null;
      });
  }
  return csrfPromise;
}

async function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const csrf = await ensureCsrfToken();
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        },
      });
      return res.ok;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function apiRequest(path, options = {}, retryOnExpired = true) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = { ...(options.headers || {}) };

  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = await ensureCsrfToken();
    if (csrf) {
      headers['X-CSRF-Token'] = csrf;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
    body:
      options.body && typeof options.body === 'object' && !(options.body instanceof FormData)
        ? JSON.stringify(options.body)
        : options.body,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (
    res.status === 401 &&
    retryOnExpired &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/register') &&
    !path.startsWith('/auth/refresh')
  ) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return apiRequest(path, options, false);
    }
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Lỗi máy chủ (${res.status})`);
    err.status = res.status;
    err.code = data?.code || null;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  get: (path) => apiRequest(path, { method: 'GET' }),
  post: (path, body) => apiRequest(path, { method: 'POST', body }),
  put: (path, body) => apiRequest(path, { method: 'PUT', body }),
  delete: (path) => apiRequest(path, { method: 'DELETE' }),
};
