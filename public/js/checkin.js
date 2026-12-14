import { api } from '/js/api.js';
import { requireUser } from '/js/session.js';

const user = requireUser('staff');
if (user) {
  const form = document.querySelector('#checkin-form');
  const codeInput = document.querySelector('#code');
  const eventInput = document.querySelector('#event-id');
  const result = document.querySelector('#result');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    result.textContent = 'Checking...';
    try {
      const response = await api('/api/checkin', {
        method: 'POST',
        body: {
          eventId: eventInput.value.trim() || undefined,
          code: codeInput.value.trim(),
        },
      });
      const location = response.location ? ` — ${response.location.city}, ${response.location.state}` : '';
      result.textContent = `ADMITTED — ${response.reference}${location} at ${response.checkedAt}`;
    } catch (error) {
      const details = error.details?.checkedAt
        ? ` First used: ${error.details.checkedAt}`
        : '';
      result.textContent = `${error.code}${details}`;
    }
  });
}
