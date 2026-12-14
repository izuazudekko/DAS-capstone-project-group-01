import { api } from '/js/api.js';
import { requireUser } from '/js/session.js';

const user = requireUser('attendee');
if (user) {
  const loading = document.querySelector('#loading');
  const error = document.querySelector('#error');
  api('/api/bookings').then((bookings) => {
    const container = document.querySelector('#bookings');
    container.replaceChildren(...bookings.map((booking) => {
      const card = document.createElement('article');
      card.className = 'card';
      const title = document.createElement('h2');
      title.textContent = booking.event?.title || 'Workshop';
      const tier = document.createElement('p');
      tier.textContent = `${booking.tierName || 'Ticket'} × ${booking.quantity}`;
      const status = document.createElement('p');
      status.textContent = `Status: ${booking.status}`;
      if (booking.status === 'pending') status.textContent = 'Payment status: Unpaid';
      const reference = document.createElement('p');
      reference.textContent = `Reference: ${booking.reference}`;
      const location = document.createElement('p');
      location.textContent = booking.location
        ? `Location: ${booking.location.city}, ${booking.location.state}${booking.location.venue ? ` — ${booking.location.venue}` : ''}`
        : `Location: ${booking.event?.city || 'Workshop location'}`;
      card.append(title, tier, status, reference, location);

      if (booking.status === 'pending') {
        const notice = document.createElement('p');
        notice.textContent = 'Payment status: Unpaid. This reservation does not grant admission and expires 15 minutes after it was created.';
        card.append(notice);
      }

      if (booking.status === 'paid' || booking.status === 'checked_in') {
        const qr = document.createElement('div');
        qr.className = 'qr';
        card.append(qr);
        new QRCode(qr, { text: booking.ticketCode, width: 160, height: 160 });
      }

      if (booking.status === 'pending') {
        const button = document.createElement('button');
        button.className = 'button';
        button.textContent = 'Cancel';
        button.addEventListener('click', async () => {
          loading.hidden = false;
          try {
            await api(`/api/bookings/${booking.reference}/cancel`, { method: 'POST' });
            window.location.reload();
          } catch (err) {
            error.textContent = err.message;
          } finally {
            loading.hidden = true;
          }
        });
        card.append(button);
      }
      return card;
    }));
    if (bookings.length === 0) container.textContent = 'You have no bookings yet.';
  }).catch((err) => {
    error.textContent = err.message;
  }).finally(() => {
    loading.hidden = true;
  });
}
