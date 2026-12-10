import { api } from './js/api.js';
import { getUser, clearSession } from './js/session.js';

const $ = (selector) => document.querySelector(selector);
const naira = (cents) =>
  `₦${(cents / 100).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function formatDate(value) {
  return new Date(value).toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function renderNavigation() {
  const header = document.querySelector('.hero');
  if (!header) return;
  const user = getUser();
  const nav = document.createElement('nav');
  const workshops = document.createElement('a');
  workshops.href = '/';
  workshops.textContent = 'Workshops';
  nav.append(workshops, document.createTextNode(' '));
  if (user?.role === 'attendee') {
    const tickets = document.createElement('a');
    tickets.href = '/tickets.html';
    tickets.textContent = 'My tickets';
    nav.append(tickets);
  } else if (user?.role === 'organizer') {
    const dashboard = document.createElement('a');
    dashboard.href = '/organizer.html';
    dashboard.textContent = 'Organizer dashboard';
    nav.append(dashboard);
  } else {
    const login = document.createElement('a');
    login.href = '/login.html';
    login.textContent = 'Login';
    nav.append(login);
  }
  if (user) {
    const logout = document.createElement('button');
    logout.className = 'button secondary';
    logout.textContent = 'Log out';
    logout.addEventListener('click', () => {
      clearSession();
      window.location.reload();
    });
    nav.append(document.createTextNode(' '), logout);
  }
  header.append(nav);
}

async function loadEvents() {
  const loading = document.createElement('p');
  loading.id = 'loading';
  loading.textContent = 'Loading workshops...';
  $('#results').replaceChildren(loading);
  try {
    const q = $('#q').value.trim();
    const city = $('#city').value;
    const maxRaw = $('#max').value;
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (city) params.set('city', city);
    if (maxRaw !== '') params.set('maxPriceCents', String(Math.round(Number(maxRaw) * 100)));
    if ($('#avail').checked) params.set('onlyAvailable', 'true');
    params.set('sort', $('#sort').value);
    const page = await api(`/api/events?${params}`);
    $('#count').textContent = `${page.total} workshop${page.total === 1 ? '' : 's'} found`;
    $('#results').replaceChildren(...page.events.map(renderCard));
  } catch (error) {
    $('#results').replaceChildren();
    $('#count').textContent = '';
    $('#checkout').hidden = false;
    $('#checkout').innerHTML = '';
    const message = document.createElement('p');
    message.className = 'errors';
    message.setAttribute('role', 'alert');
    message.textContent = error.message;
    $('#checkout').append(message);
  }
}

function renderCard(event) {
  const card = document.createElement('article');
  card.className = 'card';
  const cheapest = event.minPriceCents ?? null;
  const title = document.createElement('h3');
  title.textContent = event.title;
  const venue = document.createElement('p');
  venue.className = 'meta';
  venue.textContent = `${event.venue}, ${event.city}`;
  const date = document.createElement('p');
  date.textContent = formatDate(event.startsAt);
  const price = document.createElement('p');
  price.textContent = cheapest === null ? 'No tiers' : `From ${naira(cheapest)}`;
  card.append(title, venue, date, price);
  const button = document.createElement('button');
  button.className = 'button';
  button.textContent = 'Book seats';
  button.addEventListener('click', () => openCheckout(event));
  card.append(button);
  return card;
}

async function openCheckout(event) {
  const user = getUser();
  if (!user || user.role !== 'attendee') {
    window.location.href = '/login.html';
    return;
  }
  const box = $('#checkout');
  box.hidden = false;
  const heading = document.createElement('h2');
  heading.id = 'co-h';
  heading.textContent = `Book ${event.title}`;
  const loading = document.createElement('p');
  loading.id = 'checkout-loading';
  loading.textContent = 'Loading tiers...';
  const errorMessage = document.createElement('p');
  errorMessage.id = 'checkout-error';
  errorMessage.className = 'errors';
  errorMessage.setAttribute('role', 'alert');
  box.replaceChildren(heading, loading, errorMessage);
  box.focus();
  try {
    const full = await api(`/api/events/${event.id}`);
    const form = document.createElement('form');
    form.innerHTML = '<fieldset><legend>Choose a ticket tier</legend></fieldset>';
    const fieldset = form.querySelector('fieldset');
    full.tiers.forEach((tier) => {
      const label = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'tier';
      radio.value = tier.id;
      radio.required = true;
      radio.disabled = tier.seatsLeft < 1;
      label.append(radio, ` ${tier.name} - ${naira(tier.priceCents)} (${tier.seatsLeft} left)`);
      fieldset.append(label);
    });
    form.insertAdjacentHTML('beforeend', '<div class="field"><label for="quantity">Quantity</label><input id="quantity" name="quantity" type="number" min="1" max="10" value="1" required></div>');
    form.insertAdjacentHTML('beforeend', '<button class="button" type="submit">Book and pay</button>');
    form.addEventListener('submit', async (submitEvent) => {
      submitEvent.preventDefault();
      const tierId = new FormData(form).get('tier');
      const quantity = Number(new FormData(form).get('quantity'));
      const errorElement = $('#checkout-error');
      try {
        const booking = await api('/api/bookings', {
          method: 'POST',
          body: { tierId, quantity },
        });
        const paid = await api(`/api/bookings/${booking.reference}/pay`, {
          method: 'POST',
          body: { paymentToken: 'tok_success' },
        });
        const confirmation = document.createElement('h2');
        confirmation.textContent = 'Booking confirmed';
        const reference = document.createElement('p');
        reference.textContent = `Reference: ${paid.reference}`;
        const done = document.createElement('button');
        done.className = 'button';
        done.type = 'button';
        done.id = 'done';
        done.textContent = 'Done';
        box.replaceChildren(confirmation, reference, done);
        $('#done').addEventListener('click', () => { box.hidden = true; });
        await loadEvents();
      } catch (error) {
        errorElement.textContent = error.message;
      }
    });
    box.querySelector('#checkout-loading').remove();
    box.append(form);
  } catch (error) {
    box.querySelector('#checkout-loading')?.remove();
    $('#checkout-error').textContent = error.message;
  }
}

renderNavigation();
$('#filters').addEventListener('input', loadEvents);
$('#filters').addEventListener('submit', (event) => event.preventDefault());
loadEvents();
