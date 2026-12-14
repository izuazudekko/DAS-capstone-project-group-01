import { api } from '/js/api.js';
import { resolveDemoPayment } from '/js/mockPayment.js';
import { getToken, getUser } from '/js/session.js';
import { REGION_CITIES, fillCityOptions } from '/js/locations.js';

const $ = (selector) => document.querySelector(selector);
const naira = (kobo) =>
  `\u20A6${(kobo / 100).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const announce = (message) => {
  $('#status').textContent = message;
};

function element(tag, properties = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(properties)) {
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

let allEvents = [];
let session = null;
let searchSequence = 0;

function restoreFilters() {
  const params = new URLSearchParams(window.location.search);
  for (const id of ['q', 'state', 'max', 'sort']) {
    const value = params.get(id);
    if (value !== null) $(`#${id}`).value = value;
  }
  $('#avail').checked = params.get('available') === 'true';
}

function loadRegions() {
  for (const state of Object.keys(REGION_CITIES)) $('#state').add(new Option(state, state));
  fillCityOptions($('#city'), $('#state').value);
}

async function loadAllCities() {
  const selected = new URLSearchParams(window.location.search).get('city') || '';
  if ($('#state').value) fillCityOptions($('#city'), $('#state').value, selected);
  else {
    const cities = await api('/api/events/cities');
    const select = $('#city');
    select.replaceChildren(new Option('All available cities', ''));
    for (const city of cities) select.add(new Option(city, city));
    select.value = selected;
  }
}

function seatsLeft(event) {
  return (event.tiers || []).reduce(
    (total, tier) => total + Math.max(0, tier.seatsLeft ?? tier.capacity - tier.sold),
    0,
  );
}

function earliestPrice(event) {
  return Math.min(...(event.tiers || []).map((tier) => tier.priceCents));
}

function renderEvents() {
  const query = $('#q').value.trim();
  const city = $('#city').value;
  const state = $('#state').value;
  const maxNaira = $('#max').value;
  const onlyAvailable = $('#avail').checked;
  const sort = $('#sort').value;
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (city) params.set('city', city);
  if (state) params.set('state', state);
  if (maxNaira !== '') params.set('maxPriceCents', String(Math.round(Number(maxNaira) * 100)));
  if (onlyAvailable) params.set('onlyAvailable', 'true');
  params.set('sort', sort);
  if (onlyAvailable) params.set('onlyAvailable', 'true');
  const pageParams = new URLSearchParams();
  if (query) pageParams.set('q', query);
  if (city) pageParams.set('city', city);
  if (state) pageParams.set('state', state);
  if (maxNaira !== '') pageParams.set('max', maxNaira);
  if (sort !== 'date') pageParams.set('sort', sort);
  if (onlyAvailable) pageParams.set('available', 'true');
  history.replaceState(null, '', `${location.pathname}${pageParams.size ? `?${pageParams}` : ''}`);

  const requestId = ++searchSequence;
  api(`/api/events?${params}`).then((page) => {
    if (requestId !== searchSequence) return;
    allEvents = page.events || [];
    const cards = allEvents.map((event) => {
      const open = seatsLeft(event) > 0;
      const button = element('button', {
        class: 'button',
        type: 'button',
        onclick: () => openCheckout(event),
      }, open ? 'Book seats' : 'Sold out');
      button.disabled = !open;
      const detailsParams = new URLSearchParams();
      detailsParams.set('id', event.id);
      detailsParams.set('returnTo', `${location.pathname}${location.search}`);
      return element('article', { class: 'card' },
        element('h3', {}, element('a', {
          href: `/workshop.html?${detailsParams}`,
        }, event.title)),
        element('p', { class: 'meta' },
          `${(event.locations || []).map((location) => `${location.city}, ${location.state}`).join(' · ') || `${event.venue}, ${event.city}`} \u2022 From ${naira(earliestPrice(event))}`),
        element('p', {}, `${new Date(event.startsAt).toLocaleString('en-NG')}`),
        event.description ? element('p', {}, event.description) : '',
        element('p', { class: 'meta' },
          open ? `${seatsLeft(event)} seats left` : 'Sold out'),
        element('a', { class: 'button secondary', href: `/workshop.html?${detailsParams}` }, 'View details'),
        button,
      );
    });
    $('#count').textContent = `${allEvents.length} workshop${allEvents.length === 1 ? '' : 's'} found`;
    $('#results').replaceChildren(...cards);
    $('#empty-results').hidden = allEvents.length > 0;
  }).catch((error) => {
    if (requestId !== searchSequence) return;
    $('#count').textContent = 'Could not load workshops.';
    $('#empty-results').hidden = true;
    announce(error.message);
  });
}

function openCheckout(event) {
  if (!getToken() || getUser()?.role !== 'attendee') {
    const returnTo = `${location.pathname}${location.search}`;
    window.location.href = `/login.html?returnTo=${encodeURIComponent(returnTo)}`;
    return;
  }
  const availableLocations = (event.locations || []).filter((location) => location.tiers.some((tier) => tier.seatsLeft > 0));
  if (!availableLocations.length) return;
  const location = availableLocations[0];
  session = {
    event,
    locationId: location.id,
    tierId: location.tiers.find((candidate) => candidate.seatsLeft > 0).id,
    quantity: 1,
    bookingReference: null,
  };

  const locationSelect = element('select', { id: 'location-choice', required: '' },
    ...availableLocations.map((item) => element('option', { value: item.id }, `${item.city}, ${item.state}`)));
  const tierField = element('fieldset', { id: 'tier-options' });

  const form = element('form', { id: 'pay-form', onsubmit: pay },
    element('div', { class: 'field' }, element('label', { for: 'location-choice' }, 'Location'), locationSelect),
    tierField,
    element('div', { class: 'field' },
      element('label', { for: 'qty' }, 'Number of seats'),
      element('input', { id: 'qty', type: 'number', min: '1', value: '1', oninput: updateTotal })),
    element('p', { class: 'total' }, 'Total: ', element('strong', { id: 'total' })),
    element('div', { class: 'field' },
      element('label', { for: 'payment-method' }, 'Simulated payment method'),
      element('select', { id: 'payment-method', required: '' },
        element('option', { value: 'demo-card' }, 'Demo card'),
        element('option', { value: 'demo-wallet' }, 'Demo mobile wallet'))),
    element('div', { class: 'field' },
      element('label', { for: 'demo-pin' }, 'Simulated payment PIN (not a bank PIN)'),
      element('input', {
        id: 'demo-pin',
        type: 'password',
        inputmode: 'numeric',
        maxlength: '4',
        autocomplete: 'off',
        pattern: '[0-9]{4}',
        required: '',
      })),
    element('p', { class: 'meta' },
      'Demo only. Use 1234 to approve or 0000 to simulate a decline. Never enter your real bank PIN.'),
    element('p', { id: 'pay-error', class: 'errors', role: 'alert' }),
    element('button', { class: 'button', type: 'submit' }, 'Pay now'),
    element('button', {
      class: 'button secondary',
      type: 'button',
      onclick: closeCheckout,
    }, 'Cancel'),
  );

  $('#checkout').replaceChildren(
    element('h2', { id: 'co-h' }, `Checkout: ${event.title}`),
    element('p', { class: 'meta', id: 'checkout-location' }),
    form,
  );
  $('#checkout').hidden = false;
  locationSelect.addEventListener('change', () => {
    session.locationId = locationSelect.value;
    renderTierOptions();
  });
  function renderTierOptions() {
    const selectedLocation = availableLocations.find((item) => item.id === session.locationId);
    const availableTiers = selectedLocation.tiers.filter((tier) => tier.seatsLeft > 0);
    session.tierId = availableTiers[0]?.id;
    tierField.replaceChildren(element('legend', {}, 'Choose a ticket category'), ...availableTiers.map((option, index) =>
      element('div', { class: 'tier' },
        element('input', { type: 'radio', name: 'tier', id: `tier-${option.id}`, value: option.id,
          onchange: () => { session.tierId = option.id; syncQuantity(); }, ...(index === 0 ? { checked: '' } : {}) }),
        element('label', { for: `tier-${option.id}` }, `${option.name} – ${naira(option.priceCents)} · ${option.seatsLeft} seats left`))));
    $('#checkout-location').textContent = `${selectedLocation.city}, ${selectedLocation.state}${selectedLocation.venue ? ` — ${selectedLocation.venue}` : ''}`;
    syncQuantity();
  }
  renderTierOptions();
  syncQuantity();
  updateTotal();
  $('#checkout').focus();
  announce(`Checkout opened for ${event.title}.`);
}

function currentTier() {
  return session.event.locations.find((location) => location.id === session.locationId)?.tiers.find((tier) => tier.id === session.tierId);
}

function syncQuantity() {
  const tier = currentTier();
  const max = Math.min(tier.seatsLeft ?? tier.capacity - tier.sold, 10);
  $('#qty').max = String(max);
  if (Number($('#qty').value) > max) $('#qty').value = String(max);
  updateTotal();
}

function updateTotal() {
  if (!session) return;
  const quantity = Number($('#qty').value) || 0;
  $('#total').textContent = naira(currentTier().priceCents * quantity);
}

function closeCheckout() {
  session = null;
  $('#checkout').hidden = true;
  $('#checkout').replaceChildren();
  $('#browse-h').focus();
}

async function pay(event) {
  event.preventDefault();
  const quantity = Number($('#qty').value);
  const tier = currentTier();
  const max = Math.min(tier.seatsLeft ?? tier.capacity - tier.sold, 10);
  const error = $('#pay-error');
  const pin = $('#demo-pin');
  const payment = resolveDemoPayment($('#payment-method').value, pin.value);
  error.textContent = '';
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > max) {
    error.textContent = `Choose between 1 and ${max} seats.`;
    $('#qty').focus();
    return;
  }
  if (payment.error) {
    error.textContent = payment.error;
    pin.focus();
    return;
  }
  pin.value = '';
  const submit = $('#pay-form').querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    if (!session.bookingReference) {
      const booking = await api('/api/bookings', {
        method: 'POST',
        body: { locationId: session.locationId, tierId: tier.id, quantity },
      });
      session.bookingReference = booking.reference;
      $('#location-choice').disabled = true;
      document.querySelectorAll('#pay-form input[name="tier"]').forEach((input) => {
        input.disabled = true;
      });
      $('#qty').disabled = true;
    }
    const paid = await api(`/api/bookings/${session.bookingReference}/pay`, {
      method: 'POST',
      body: { paymentToken: payment.paymentToken },
    });
    $('#checkout').replaceChildren(
      element('h2', { id: 'co-h' }, 'Booking confirmed'),
      element('p', {}, `Reference ${paid.reference}: ${quantity} × ${tier.name} at ${paid.location?.city}, ${paid.location?.state}. Paid ${naira(paid.amountCents)}.`),
      element('a', { class: 'button', href: '/tickets.html' }, 'View my ticket'),
      element('button', { class: 'button secondary', type: 'button', onclick: closeCheckout }, 'Back'),
    );
    announce(`Booking confirmed. Reference ${paid.reference}.`);
    renderEvents();
  } catch (paymentError) {
    error.textContent = session.bookingReference
      ? `${paymentError.message} Your booking is still pending; you can retry the simulated payment.`
      : paymentError.message;
    submit.disabled = false;
  }
}

loadRegions();
restoreFilters();
loadAllCities().then(renderEvents).catch(renderEvents);
$('#filters').addEventListener('input', renderEvents);
$('#state').addEventListener('change', () => { loadAllCities().then(renderEvents); });
$('#filters').addEventListener('submit', (event) => event.preventEvent?.() || event.preventDefault());
$('#filters').addEventListener('reset', () => {
  setTimeout(() => { loadAllCities().then(renderEvents).catch(renderEvents); });
});
