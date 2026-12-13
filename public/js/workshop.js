import { api } from '/js/api.js';
import { getToken, getUser } from '/js/session.js';

const $ = (selector) => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const eventId = params.get('id');
const returnTo = params.get('returnTo');

function money(kobo) {
  return `\u20A6${(kobo / 100).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function safeReturnTo(value) {
  return value?.startsWith('/') && !value.startsWith('//') ? value : '/';
}

$('#back-to-list').href = safeReturnTo(returnTo);

function showBookingForm(workshop) {
  if (!getToken() || getUser()?.role !== 'attendee') {
    const destination = `${location.pathname}${location.search}`;
    location.href = `/login.html?returnTo=${encodeURIComponent(destination)}`;
    return;
  }

  const tiers = workshop.tiers.filter((tier) => tier.seatsLeft > 0);
  if (!tiers.length) {
    $('#status').textContent = 'This workshop is sold out.';
    return;
  }

  const tierSelect = document.createElement('select');
  tierSelect.id = 'ticket-tier';
  tierSelect.setAttribute('aria-label', 'Ticket category');
  for (const tier of tiers) {
    const option = new Option(
      `${tier.name} — ${money(tier.priceCents)} (${tier.seatsLeft} available)`,
      tier.id,
    );
    tierSelect.add(option);
  }
  const quantityLabel = document.createElement('label');
  quantityLabel.htmlFor = 'ticket-quantity';
  quantityLabel.textContent = 'Number of tickets';
  const quantity = document.createElement('input');
  quantity.id = 'ticket-quantity';
  quantity.type = 'number';
  quantity.min = '1';
  quantity.max = String(Math.min(tiers[0].seatsLeft, 10));
  quantity.value = '1';
  quantity.required = true;

  const form = document.createElement('form');
  form.append(
    tierSelect,
    quantityLabel,
    quantity,
    document.createElement('br'),
  );
  const feedback = document.createElement('p');
  feedback.className = 'errors';
  feedback.setAttribute('role', 'alert');
  const submit = document.createElement('button');
  submit.className = 'button';
  submit.type = 'submit';
  submit.textContent = 'Continue to payment';
  form.append(feedback, submit);
  $('#booking').replaceChildren(
    Object.assign(document.createElement('h2'), { textContent: 'Book this workshop' }),
    form,
  );
  $('#booking').hidden = false;

  function updateTierLimit() {
    const selected = tiers.find((tier) => tier.id === tierSelect.value);
    quantity.max = String(Math.min(selected.seatsLeft, 10));
    if (Number(quantity.value) > Number(quantity.max)) quantity.value = quantity.max;
  }
  tierSelect.addEventListener('change', updateTierLimit);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedback.textContent = '';
    const selected = tiers.find((tier) => tier.id === tierSelect.value);
    const count = Number(quantity.value);
    if (!Number.isSafeInteger(count) || count < 1 || count > Math.min(selected.seatsLeft, 10)) {
      feedback.textContent = 'Choose a valid ticket quantity.';
      return;
    }
    submit.disabled = true;
    try {
      const booking = await api('/api/bookings', {
        method: 'POST',
        body: { tierId: selected.id, quantity: count },
      });
      const paid = await api(`/api/bookings/${booking.reference}/pay`, {
        method: 'POST',
        body: { paymentToken: 'tok_success' },
      });
      feedback.className = 'success';
      feedback.textContent = `Booking confirmed: ${paid.reference}. Paid ${money(paid.amountCents)}. `;
      const ticketLink = document.createElement('a');
      ticketLink.href = '/tickets.html';
      ticketLink.textContent = 'View my ticket';
      feedback.append(ticketLink);
      submit.hidden = true;
    } catch (error) {
      feedback.textContent = error.message;
      submit.disabled = false;
    }
  });
}

async function loadWorkshop() {
  if (!eventId) throw new Error('No workshop was specified.');
  const workshop = await api(`/api/events/${encodeURIComponent(eventId)}`);
  document.title = `${workshop.title} | CraftLab`;
  const detail = $('#details');
  detail.replaceChildren();
  const heading = document.createElement('h2');
  heading.textContent = workshop.title;
  const description = document.createElement('p');
  description.textContent = workshop.description || 'Details for this workshop will be added by the organizer.';
  const location = document.createElement('p');
  location.textContent = `${workshop.venue}, ${workshop.city}`;
  const date = document.createElement('p');
  date.textContent = new Date(workshop.startsAt).toLocaleString();
  const organizer = document.createElement('p');
  organizer.textContent = `Organizer: ${workshop.organizer?.name || 'CraftLab organizer'}`;
  const tiersHeading = document.createElement('h3');
  tiersHeading.textContent = 'Ticket categories';
  const tiers = document.createElement('ul');
  for (const tier of workshop.tiers) {
    const item = document.createElement('li');
    item.textContent = `${tier.name} — ${money(tier.priceCents)} — ${tier.seatsLeft} seats available`;
    tiers.append(item);
  }
  const book = document.createElement('button');
  book.className = 'button';
  book.textContent = 'Book now';
  book.disabled = workshop.seatsLeft <= 0;
  book.addEventListener('click', () => showBookingForm(workshop));
  detail.append(heading, description, location, date, organizer, tiersHeading, tiers, book);
  detail.hidden = false;
  $('#loading').hidden = true;
}

loadWorkshop().catch((error) => {
  $('#loading').hidden = true;
  $('#error').textContent = error.message;
});
