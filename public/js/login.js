import { api } from '/js/api.js';
import { saveSession } from '/js/session.js';

const loading = document.querySelector('#loading');
const error = document.querySelector('#error');

async function submit(path, body) {
  loading.hidden = false;
  error.textContent = '';
  try {
    const result = await api(path, { method: 'POST', body });
    saveSession(result.token, result.user);
    const returnTo = new URLSearchParams(window.location.search).get('returnTo');
    if (result.user.role === 'attendee' && returnTo?.startsWith('/') && !returnTo.startsWith('//')) {
      window.location.href = returnTo;
      return;
    }
    window.location.href =
      result.user.role === 'organizer'
        ? '/organizer.html'
        : result.user.role === 'staff'
          ? '/checkin.html'
          : '/tickets.html';
  } catch (err) {
    error.textContent = err.message;
  } finally {
    loading.hidden = true;
  }
}

document.querySelector('#signup').addEventListener('submit', (event) => {
  event.preventDefault();
  submit('/api/auth/signup', {
    email: document.querySelector('#signup-email').value,
    password: document.querySelector('#signup-password').value,
  });
});

document.querySelector('#login').addEventListener('submit', (event) => {
  event.preventDefault();
  submit('/api/auth/login', {
    email: document.querySelector('#login-email').value,
    password: document.querySelector('#login-password').value,
  });
});
