const TOKEN_KEY = 'craftlab.token';
const USER_KEY = 'craftlab.user';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function saveSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function requireUser(role) {
  const user = getUser();
  if (!getToken() || !user || (role && user.role !== role)) {
    window.location.href = '/login.html';
    return null;
  }
  return user;
}
