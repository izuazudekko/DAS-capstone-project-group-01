import { getToken, clearSession } from './session.js';

export async function api(path, options = {}) {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');

  const response = await fetch(path, {
    ...options,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  let payload;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    if (response.status === 401) clearSession();
    const error = new Error(payload?.error?.message || 'Request failed');
    error.code = payload?.error?.code || 'HTTP_ERROR';
    error.details = payload?.error?.details;
    error.status = response.status;
    throw error;
  }
  return payload;
}
