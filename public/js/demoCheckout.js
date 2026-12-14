import { api } from '/js/api.js';
import { getToken, getUser } from '/js/session.js';

const params = new URLSearchParams(location.search);
const reference = params.get('reference');
const error = document.querySelector('#checkout-error');
const form = document.querySelector('#demo-card-form');
const fields = ['#card-number', '#expiry', '#cvv', '#pin'].map((selector) => document.querySelector(selector));

if (!getToken() || getUser()?.role !== 'attendee') {
  location.assign(`/login.html?returnTo=${encodeURIComponent(location.pathname + location.search)}`);
} else if (!reference) {
  form.hidden = true;
  error.textContent = 'A reservation reference is required.';
} else {
  document.querySelector('#reservation').textContent = `Reservation reference: ${reference} · DEMO PAYMENT ONLY`;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.textContent = '';
    const [card, expiry, cvv, pin] = fields.map((field) => field.value.trim());
    for (const field of fields) field.value = '';
    if (card.replaceAll(' ', '') !== '4242424242424242' || expiry !== '12/28' || cvv !== '123' || pin !== '1234') {
      error.textContent = 'Test details did not match. Use only the fictional values shown on this DEMO PAYMENT ONLY page.';
      return;
    }
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const paid = await api(`/api/bookings/${encodeURIComponent(reference)}/pay`, {
        method: 'POST', body: { paymentToken: 'tok_success' },
      });
      location.replace(`/confirmation.html?reference=${encodeURIComponent(paid.reference)}`);
    } catch (cause) {
      error.textContent = cause.message;
      button.disabled = false;
    }
  });
  window.addEventListener('beforeunload', (event) => {
    if (fields.some((field) => field.value.length > 0)) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
}
