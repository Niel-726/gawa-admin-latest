const BASE_URL = import.meta.env.VITE_API_URL || '/api';
const TOKEN_STORAGE_KEY = 'gawa_admin_token';

function getStoredToken() {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

function persistToken(nextToken) {
  try {
    if (typeof window === 'undefined') return;
    if (nextToken) window.localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {}
}

let token = getStoredToken();

export function setToken(t) {
  token = t;
  persistToken(t);
}

export function getToken() {
  return token;
}

function clearAuthSession() {
  token = null;
  persistToken(null);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('auth:expired'));
  }
}

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      clearAuthSession();
    }
    throw { status: res.status, ...data };
  }
  return data;
}

export function get(path) {
  return request(path);
}

export function post(path, body) {
  return request(path, { method: 'POST', body: JSON.stringify(body) });
}

export function patch(path, body) {
  return request(path, { method: 'PATCH', body: JSON.stringify(body) });
}

export function put(path, body) {
  return request(path, { method: 'PUT', body: JSON.stringify(body) });
}

export function del(path) {
  return request(path, { method: 'DELETE' });
}
