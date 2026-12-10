import { workshops } from './data.js';

const HOLD_SECONDS = 10 * 60;
const $ = (s) => document.querySelector(s);
const naira = (kobo) =>
  '\u20A6' + (kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const left = (t) => t.capacity - t.sold;
const seatsLeft = (w) => w.tiers.reduce((n, t) => n + left(t), 0);
const fromPrice = (w) => Math.min(...w.tiers.map((t) => t.priceCents));
const when = (iso) => new Date(iso).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
const announce = (msg) => { $('#status').textContent = msg; };

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  node.append(...kids);
  return node;
}

/* ---------- Browse and filter ---------- */
function applyFilters(list, f) {
  const out = list.filter((w) =>
    (!f.q || `${w.title} ${w.venue}`.toLowerCase().includes(f.q)) &&
    (!f.city || w.city === f.city) &&
    (f.maxCents === null || fromPrice(w) <= f.maxCents) &&
    (!f.onlyAvailable || seatsLeft(w) > 0));
  out.sort(f.sort === 'price'
    ? (a, b) => fromPrice(a) - fromPrice(b)
    : (a, b) => a.startsAt.localeCompare(b.startsAt));
  return out;
}

function card(w) {
  const open = seatsLeft(w) > 0;
  const btn = el('button', {
    class: 'button', type: 'button',
    'aria-label': `Book seats for ${w.title}`,
    onclick: () => openCheckout(w),
  }, open ? 'Book seats' : 'Sold out');
  btn.disabled = !open;
  return el('article', { class: 'card' },
    el('h3', {}, w.title),
    el('p', { class: 'meta' }, `${w.venue}, ${w.city} \u2022 From ${naira(fromPrice(w))}`),
    el('p', {}, w.description),
    el('p', { class: 'meta' }, `${when(w.startsAt)} \u2022 ${open ? seatsLeft(w) + ' seats left' : 'Sold out'}`),
    btn);
}

function renderResults() {
  const raw = $('#max').value;
  const items = applyFilters(workshops, {
    q: $('#q').value.trim().toLowerCase(),
    city: $('#city').value,
    maxCents: raw === '' ? null : Math.round(Number(raw) * 100),
    onlyAvailable: $('#avail').checked,
    sort: $('#sort').value,
  });
  $('#count').textContent = `${items.length} workshop${items.length === 1 ? '' : 's'} found`;
  $('#results').replaceChildren(...items.map(card));
}

/* ---------- Checkout ---------- */
let session = null; // { w, tierId, expiresAt, timerId }
const currentTier = () => session.w.tiers.find((t) => t.id === session.tierId);

function stopTimer() {
  if (session && session.timerId) { clearInterval(session.timerId); session.timerId = null; }
}

function field(id, label, attrs = {}) {
  return el('div', { class: 'field' },
    el('label', { for: id }, label),
    el('input', { id, name: id, ...attrs }));
}

function updateTotal() {
  const qty = Number($('#qty').value) || 0;
  $('#total').textContent = naira(currentTier().priceCents * qty);
}

function syncQty() {
  const max = Math.min(left(currentTier()), 10);
  $('#qty').max = String(max);
  if (Number($('#qty').value) > max) $('#qty').value = String(max);
}

function buildCheckout() {
  const { w } = session;
  const tiers = w.tiers.map((t) => {
    const radio = el('input', {
      type: 'radio', name: 'tier', id: `tier-${t.id}`, value: t.id,
      onchange: () => { session.tierId = t.id; syncQty(); updateTotal(); },
    });
    radio.checked = t.id === session.tierId;
    radio.disabled = left(t) === 0;
    return el('div', { class: 'tier' }, radio,
      el('label', { for: `tier-${t.id}` },
        `${t.name} \u2013 ${naira(t.priceCents)} (${left(t) ? left(t) + ' left' : 'sold out'})`));
  });

  const form = el('form', { id: 'pay-form', novalidate: '', onsubmit: pay },
    el('fieldset', {}, el('legend', {}, 'Choose a ticket tier'), ...tiers),
    field('qty', 'Number of seats (max 10)', { type: 'number', min: '1', max: '10', value: '1', oninput: updateTotal }),
    el('p', { class: 'total' }, 'Total: ', el('strong', { id: 'total' })),
    el('fieldset', {},
      el('legend', {}, 'Mock card payment (no real charge)'),
      field('holder', 'Name on card', { autocomplete: 'cc-name' }),
      field('card', 'Card number', { inputmode: 'numeric', autocomplete: 'cc-number', placeholder: '4242 4242 4242 4242' }),
      field('exp', 'Expiry (MM/YY)', { autocomplete: 'cc-exp', placeholder: '12/28' }),
      field('cvv', 'CVV', { inputmode: 'numeric', maxlength: '3', autocomplete: 'cc-csc' })),
    el('ul', { id: 'errors', class: 'errors', role: 'alert' }),
    el('button', { class: 'button', type: 'submit' }, 'Pay now'),
    el('button', { class: 'button secondary', type: 'button', onclick: closeCheckout }, 'Cancel'));

  return el('div', {},
    el('h2', { id: 'co-h' }, `Checkout: ${w.title}`),
    el('p', { class: 'meta' }, `${w.venue}, ${w.city} \u2022 ${when(w.startsAt)}`),
    el('p', { id: 'timer', role: 'timer', class: 'timer' }),
    form);
}

function openCheckout(w) {
  stopTimer();
  session = {
    w,
    tierId: w.tiers.find((t) => left(t) > 0).id,
    expiresAt: Date.now() + HOLD_SECONDS * 1000,
    timerId: null,
  };
  const box = $('#checkout');
  box.replaceChildren(buildCheckout());
  box.hidden = false;
  syncQty();
  updateTotal();
  session.timerId = setInterval(tick, 1000);
  tick();
  box.focus();
  box.scrollIntoView({ behavior: 'smooth' });
  announce(`Seats held for ${HOLD_SECONDS / 60} minutes.`);
}

function closeCheckout() {
  stopTimer();
  session = null;
  $('#checkout').hidden = true;
  $('#checkout').replaceChildren();
  $('#browse-h').focus();
}

function tick() {
  const secs = Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000));
  const t = $('#timer');
  if (!t) return;
  if (secs === 60) announce('One minute left to pay.');
  if (secs > 0) {
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    t.textContent = `Seats held for ${mm}:${ss}`;
    return;
  }
  stopTimer();
  t.textContent = 'Your hold expired.';
  $('#pay-form').querySelectorAll('input, button[type=submit]').forEach((n) => { n.disabled = true; });
  $('#checkout').append(el('button', {
    class: 'button', type: 'button', onclick: () => openCheckout(session.w),
  }, 'Start again'));
  announce('Your seat hold expired.');
}

/* ---------- Mock payment ---------- */
function luhn(num) {
  let sum = 0, dbl = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = Number(num[i]);
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

function validExpiry(v) {
  const m = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(v);
  return !!m && new Date(2000 + Number(m[2]), Number(m[1]), 1) > new Date();
}

function showErrors(errs) {
  document.querySelectorAll('#pay-form input').forEach((i) => i.removeAttribute('aria-invalid'));
  errs.forEach(([id]) => $('#' + id).setAttribute('aria-invalid', 'true'));
  $('#errors').replaceChildren(...errs.map(([, msg]) => el('li', {}, msg)));
}

function pay(event) {
  event.preventDefault();
  if (Date.now() >= session.expiresAt) return;
  const tier = currentTier();
  const qty = Number($('#qty').value);
  const maxQty = Math.min(left(tier), 10);
  const num = $('#card').value.replace(/\s+/g, '');
  const errs = [];
  if (!Number.isInteger(qty) || qty < 1 || qty > maxQty) errs.push(['qty', `Choose between 1 and ${maxQty} seats.`]);
  if (!$('#holder').value.trim()) errs.push(['holder', 'Enter the name on the card.']);
  if (!/^\d{16}$/.test(num) || !luhn(num)) errs.push(['card', 'Enter a valid 16-digit card number.']);
  if (!validExpiry($('#exp').value.trim())) errs.push(['exp', 'Enter a future expiry as MM/YY.']);
  if (!/^\d{3}$/.test($('#cvv').value)) errs.push(['cvv', 'CVV must be 3 digits.']);
  showErrors(errs);
  if (errs.length) { $('#' + errs[0][0]).focus(); return; }
  if (num === '4000000000000002') { // mock decline card
    showErrors([['card', 'Payment declined. Try another card.']]);
    $('#card').focus();
    return;
  }
  complete(tier, qty);
}

function complete(tier, qty) {
  const total = tier.priceCents * qty;
  const ref = 'CL-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  tier.sold += qty;
  stopTimer();
  $('#checkout').replaceChildren(el('div', {},
    el('h2', { id: 'co-h' }, 'Booking confirmed'),
    el('p', {}, `Reference ${ref}: ${qty} \u00D7 ${tier.name} for ${session.w.title}. Paid ${naira(total)}.`),
    el('button', { class: 'button', type: 'button', onclick: closeCheckout }, 'Back to workshops')));
  $('#checkout').focus();
  renderResults();
  announce(`Booking confirmed. Reference ${ref}.`);
}

/* ---------- Start ---------- */
$('#filters').addEventListener('input', renderResults);
$('#filters').addEventListener('submit', (e) => e.preventDefault());
renderResults();
