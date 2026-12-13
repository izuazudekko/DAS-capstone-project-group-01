import { api } from '/js/api.js';
import { getToken, getUser } from '/js/session.js';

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
  const maxNaira = $('#max').value;
  const onlyAvailable = $('#avail').checked;
  const sort = $('#sort').value;
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (city) params.set('city', city);
  if (maxNaira !== '') params.set('maxPriceCents', String(Math.round(Number(maxNaira) * 100)));
  if (onlyAvailable) params.set('onlyAvailable', 'true');
  params.set('sort', sort);

  api(`/api/events?${params}`).then((page) => {
    allEvents = page.events || [];
    const cards = allEvents.map((event) => {
      const open = seatsLeft(event) > 0;
      const button = element('button', {
        class: 'button',
        type: 'button',
        onclick: () => openCheckout(event),
      }, open ? 'Book seats' : 'Sold out');
      button.disabled = !open;
      return element('article', { class: 'card' },
        element('h3', {}, event.title),
        element('p', { class: 'meta' },
          `${event.venue}, ${event.city} \u2022 From ${naira(earliestPrice(event))}`),
        element('p', {}, `${new Date(event.startsAt).toLocaleString('en-NG')}`),
        element('p', { class: 'meta' },
          open ? `${seatsLeft(event)} seats left` : 'Sold out'),
        button,
      );
    });
    $('#count').textContent = `${allEvents.length} workshop${allEvents.length === 1 ? '' : 's'} found`;
    $('#results').replaceChildren(...cards);
  }).catch((error) => {
    $('#count').textContent = 'Could not load workshops.';
    announce(error.message);
  });
}

function openCheckout(event) {
  if (!getToken() || getUser()?.role !== 'attendee') {
    window.location.href = '/login.html';
    return;
  }
  const availableTiers = (event.tiers || []).filter((tier) =>
    (tier.seatsLeft ?? tier.capacity - tier.sold) > 0);
  if (availableTiers.length === 0) return;

  const tier = availableTiers[0];
  session = {
    event,
    tierId: tier.id,
    quantity: 1,
  };

  const tierInputs = availableTiers.map((option) =>
    element('div', { class: 'tier' },
      element('input', {
        type: 'radio',
        name: 'tier',
        id: `tier-${option.id}`,
        value: option.id,
        onchange: () => {
          session.tierId = option.id;
          syncQuantity();
        },
        ...(option.id === tier.id ? { checked: '' } : {}),
      }),
      element('label', { for: `tier-${option.id}` },
        `${option.name} \u2013 ${naira(option.priceCents)}`),
    ));

  const form = element('form', { id: 'pay-form', onsubmit: pay },
    element('fieldset', {}, element('legend', {}, 'Choose a ticket tier'), ...tierInputs),
    element('div', { class: 'field' },
      element('label', { for: 'qty' }, 'Number of seats'),
      element('input', { id: 'qty', type: 'number', min: '1', value: '1', oninput: updateTotal })),
    element('p', { class: 'total' }, 'Total: ', element('strong', { id: 'total' })),
    element('div', { class: 'field' },
      element('label', { for: 'payment-token' }, 'Mock payment token'),
      element('input', { id: 'payment-token', value: 'tok_success', required: '' })),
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
    element('p', { class: 'meta' }, `${event.venue}, ${event.city}`),
    form,
  );
  $('#checkout').hidden = false;
  syncQuantity();
  updateTotal();
  $('#checkout').focus();
  announce(`Checkout opened for ${event.title}.`);
}

function currentTier() {
  return session.event.tiers.find((tier) => tier.id === session.tierId);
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
  error.textContent = '';
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > max) {
    error.textContent = `Choose between 1 and ${max} seats.`;
    $('#qty').focus();
    return;
  }
  try {
    const booking = await api('/api/bookings', {
      method: 'POST',
      body: { tierId: tier.id, quantity },
    });
    const paid = await api(`/api/bookings/${booking.reference}/pay`, {
      method: 'POST',
      body: { paymentToken: $('#payment-token').value.trim() || 'tok_success' },
    });
    $('#checkout').replaceChildren(
      element('h2', { id: 'co-h' }, 'Booking confirmed'),
      element('p', {}, `Reference ${paid.reference}: ${quantity} \u00D7 ${tier.name}. Paid ${naira(paid.amountCents)}.`),
      element('a', { class: 'button', href: '/tickets.html' }, 'View my ticket'),
      element('button', { class: 'button secondary', type: 'button', onclick: closeCheckout }, 'Back'),
    );
    announce(`Booking confirmed. Reference ${paid.reference}.`);
    renderEvents();
  } catch (paymentError) {
    error.textContent = paymentError.message;
  }
}

$('#filters').addEventListener('input', renderEvents);
$('#filters').addEventListener('submit', (event) => event.preventEvent?.() || event.preventDefault());
renderEvents();
