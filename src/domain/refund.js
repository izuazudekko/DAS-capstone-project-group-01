const DAY_MS = 24 * 60 * 60 * 1000;

/** Return the integer refund in the same currency unit as amountCents. */
export function calculateRefund(amountCents, eventStartsAt, cancelledAt) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) return 0;
  const start = new Date(eventStartsAt).getTime();
  const cancelled = new Date(cancelledAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(cancelled) || cancelled >= start) return 0;
  const remaining = start - cancelled;
  const percent = remaining >= 7 * DAY_MS ? 100
    : remaining >= 3 * DAY_MS ? 75
      : remaining >= DAY_MS ? 50 : 0;
  return Math.floor((amountCents * percent) / 100);
}
