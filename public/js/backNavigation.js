export function craftLabBackTarget({ currentUrl, referrer, historyLength }) {
  const current = new URL(currentUrl);
  try {
    const previous = new URL(referrer);
    if (historyLength > 1 && previous.origin === current.origin && previous.href !== current.href) return null;
  } catch {}
  return '/';
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
const currentUrl = window.location.href;
const fallback = craftLabBackTarget({
  currentUrl,
  referrer: document.referrer,
  historyLength: window.history.length,
});
const button = document.createElement('button');
button.type = 'button';
button.className = 'button secondary back-button';
button.textContent = '← Back';
button.setAttribute('aria-label', 'Go back to the previous CraftLab page');
button.addEventListener('click', () => {
  const form = document.querySelector('#demo-card-form');
  const incomplete = form && [...form.querySelectorAll('input')].some((input) => input.value.length > 0);
  if (incomplete && !window.confirm('Leave demo checkout? Your entered details will be cleared and the unpaid reservation will remain active.')) return;
  if (fallback) window.location.assign(fallback);
  else window.history.back();
});
document.querySelector('.hero')?.prepend(button);
}
