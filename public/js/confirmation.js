import { api } from '/js/api.js';
import { requireUser } from '/js/session.js';

const user = requireUser('attendee');
const reference = new URLSearchParams(location.search).get('reference');
if (user && reference) {
  api(`/api/bookings/${encodeURIComponent(reference)}`).then((booking) => {
    const section = document.querySelector('#confirmation');
    section.hidden = false;
    section.replaceChildren(
      Object.assign(document.createElement('h2'), { textContent: booking.status === 'paid' ? 'DEMO PAYMENT ONLY · Paid' : `Reservation ${booking.paymentStatus}` }),
      Object.assign(document.createElement('p'), { textContent: `Reference: ${booking.reference}` }),
      Object.assign(document.createElement('p'), { textContent: `Status: ${booking.paymentStatus}` }),
    );
    if (booking.ticketCode && ['paid', 'checked_in'].includes(booking.status)) {
      const qr = document.createElement('div');
      qr.className = 'qr';
      section.append(qr, Object.assign(document.createElement('p'), { textContent: 'This ticket was issued after simulated demo payment. No real financial transaction occurred.' }));
      new QRCode(qr, { text: booking.ticketCode, width: 180, height: 180 });
    }
    document.querySelector('#loading').hidden = true;
  }).catch((cause) => {
    document.querySelector('#loading').hidden = true;
    document.querySelector('#error').textContent = cause.message;
  });
}
