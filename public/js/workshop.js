import { api } from '/js/api.js';
import { resolveDemoPayment } from '/js/mockPayment.js';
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

  const locations = (workshop.locations ?? []).filter((item) => item.tiers.some((tier) => tier.seatsLeft > 0));
  if (!locations.length) {
    $('#status').textContent = 'This workshop is sold out.';
    return;
  }

  const locationSelect = document.createElement('select');
  locationSelect.id = 'booking-location';
  locations.forEach((item) => locationSelect.add(new Option(`${item.city}, ${item.state}`, item.id)));
  const locationLabel = document.createElement('label');
  locationLabel.htmlFor = locationSelect.id;
  locationLabel.textContent = 'State/Region and city';
  const locationField = document.createElement('div');
  locationField.className = 'field';
  locationField.append(locationLabel, locationSelect);
  let tiers = [];
  const tierSelect = document.createElement('select');
  tierSelect.id = 'ticket-tier';
  tierSelect.setAttribute('aria-label', 'Ticket category');
  const quantityLabel = document.createElement('label');
  quantityLabel.htmlFor = 'ticket-quantity';
  quantityLabel.textContent = 'Number of tickets';
  const quantity = document.createElement('input');
  quantity.id = 'ticket-quantity';
  quantity.type = 'number';
  quantity.min = '1';
  quantity.max = '10';
  quantity.value = '1';
  quantity.required = true;

  const tierLabel = document.createElement('label');
  tierLabel.htmlFor = 'ticket-tier';
  tierLabel.textContent = 'Ticket category';
  const tierField = document.createElement('div');
  tierField.className = 'field';
  tierField.append(tierLabel, tierSelect);
  const quantityField = document.createElement('div');
  quantityField.className = 'field';
  quantityField.append(quantityLabel, quantity);

  const total = document.createElement('p');
  total.className = 'total';
  const totalValue = document.createElement('strong');
  totalValue.id = 'booking-total';
  total.append('Total payable: ', totalValue);
  const methodLabel = document.createElement('label');
  methodLabel.htmlFor = 'payment-method';
  methodLabel.textContent = 'Simulated payment method';
  const method = document.createElement('select');
  method.id = 'payment-method';
  method.required = true;
  method.add(new Option('Demo card', 'demo-card'));
  method.add(new Option('Demo mobile wallet', 'demo-wallet'));
  const methodField = document.createElement('div');
  methodField.className = 'field';
  methodField.append(methodLabel, method);
  const pinLabel = document.createElement('label');
  pinLabel.htmlFor = 'demo-pin';
  pinLabel.textContent = 'Simulated payment PIN (not a bank PIN)';
  const pin = document.createElement('input');
  pin.id = 'demo-pin';
  pin.type = 'password';
  pin.inputMode = 'numeric';
  pin.maxLength = 4;
  pin.autocomplete = 'off';
  pin.pattern = '[0-9]{4}';
  pin.required = true;
  const pinField = document.createElement('div');
  pinField.className = 'field';
  pinField.append(pinLabel, pin);
  const demoHint = document.createElement('p');
  demoHint.className = 'meta';
  demoHint.textContent = 'Demo only. Use 1234 to approve or 0000 to simulate a decline. Never enter your real bank PIN.';

  const form = document.createElement('form');
  form.append(
    locationField,
    tierField,
    quantityField,
    total,
    methodField,
    pinField,
    demoHint,
  );
  const feedback = document.createElement('p');
  feedback.className = 'errors';
  feedback.setAttribute('role', 'alert');
  const submit = document.createElement('button');
  submit.className = 'button';
  submit.type = 'submit';
  submit.textContent = 'Pay now';
  form.append(feedback, submit);
  $('#booking').replaceChildren(
    Object.assign(document.createElement('h2'), { textContent: 'Book this workshop' }),
    form,
  );
  $('#booking').hidden = false;

  let bookingReference = null;
  function updateLocation() {
    const selectedLocation = locations.find((item) => item.id === locationSelect.value);
    tiers = selectedLocation.tiers.filter((tier) => tier.seatsLeft > 0);
    tierSelect.replaceChildren(...tiers.map((tier) => new Option(
      `${tier.name} — ${money(tier.priceCents)} (${tier.seatsLeft} available)`, tier.id,
    )));
    quantity.value = '1';
    quantity.max = String(Math.min(tiers[0]?.seatsLeft ?? 1, 10));
    updateTotal();
  }
  function updateTotal() {
    const selected = tiers.find((tier) => tier.id === tierSelect.value);
    totalValue.textContent = money(selected.priceCents * Number(quantity.value || 0));
  }

  function updateTierLimit() {
    const selected = tiers.find((tier) => tier.id === tierSelect.value);
    quantity.max = String(Math.min(selected.seatsLeft, 10));
    if (Number(quantity.value) > Number(quantity.max)) quantity.value = quantity.max;
    updateTotal();
  }
  locationSelect.addEventListener('change', updateLocation);
  tierSelect.addEventListener('change', updateTierLimit);
  quantity.addEventListener('input', updateTotal);
  updateLocation();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedback.textContent = '';
    const selected = tiers.find((tier) => tier.id === tierSelect.value);
    const count = Number(quantity.value);
    if (!Number.isSafeInteger(count) || count < 1 || count > Math.min(selected.seatsLeft, 10)) {
      feedback.textContent = 'Choose a valid ticket quantity.';
      return;
    }
    const payment = resolveDemoPayment(method.value, pin.value);
    if (payment.error) {
      feedback.textContent = payment.error;
      pin.focus();
      return;
    }
    pin.value = '';
    submit.disabled = true;
    try {
      if (!bookingReference) {
        const booking = await api('/api/bookings', {
          method: 'POST',
          body: { locationId: locationSelect.value, tierId: selected.id, quantity: count },
        });
        bookingReference = booking.reference;
        locationSelect.disabled = true;
        tierSelect.disabled = true;
        quantity.disabled = true;
      }
      const paid = await api(`/api/bookings/${bookingReference}/pay`, {
        method: 'POST',
        body: { paymentToken: payment.paymentToken },
      });
      feedback.className = 'success';
      feedback.textContent = `Booking confirmed: ${paid.reference} — ${paid.location?.city}, ${paid.location?.state}. Paid ${money(paid.amountCents)}. `;
      const ticketLink = document.createElement('a');
      ticketLink.href = '/tickets.html';
      ticketLink.textContent = 'View my ticket';
      feedback.append(ticketLink);
      submit.hidden = true;
    } catch (error) {
      feedback.textContent = bookingReference
        ? `${error.message} Your booking is still pending; you can retry the simulated payment.`
        : error.message;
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
  location.textContent = (workshop.locations ?? []).map((item) => `${item.city}, ${item.state}${item.venue ? ` — ${item.venue}` : ''}`).join(' · ');
  const date = document.createElement('p');
  date.textContent = new Date(workshop.startsAt).toLocaleString();
  const organizer = document.createElement('p');
  organizer.textContent = `Organizer: ${workshop.organizer?.name || 'CraftLab organizer'}`;
  const tiersHeading = document.createElement('h3');
  tiersHeading.textContent = 'Ticket categories';
  const tiers = document.createElement('ul');
  for (const place of workshop.locations ?? []) {
    const item = document.createElement('li');
    item.textContent = `${place.city}, ${place.state}${place.venue ? ` — ${place.venue}` : ''}`;
    const categories = document.createElement('ul');
    for (const tier of place.tiers) {
      const category = document.createElement('li');
      category.textContent = `${tier.name} — ${money(tier.priceCents)} — ${tier.seatsLeft} seats available`;
      categories.append(category);
    }
    item.append(categories);
    tiers.append(item);
  }
  const book = document.createElement('button');
  book.className = 'button';
  book.textContent = 'Book now';
  book.disabled = !(workshop.locations ?? []).some((place) => place.tiers.some((tier) => tier.seatsLeft > 0));
  book.addEventListener('click', () => showBookingForm(workshop));
  detail.append(heading, description, location, date, organizer, tiersHeading, tiers, book);
  detail.hidden = false;
  $('#loading').hidden = true;
}

loadWorkshop().catch((error) => {
  $('#loading').hidden = true;
  $('#error').textContent = error.message;
});
