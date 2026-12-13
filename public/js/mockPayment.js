const PAYMENT_METHODS = new Set(['demo-card', 'demo-wallet']);

export function resolveDemoPayment(method, pin) {
  if (!PAYMENT_METHODS.has(method)) {
    return { error: 'Choose a simulated payment method.' };
  }
  if (!/^\d{4}$/.test(pin)) {
    return { error: 'Enter the four-digit demo PIN.' };
  }
  if (pin === '1234') return { paymentToken: 'tok_success' };
  if (pin === '0000') return { paymentToken: 'tok_declined' };
  return { error: 'Invalid demo PIN. Use 1234 to approve or 0000 to simulate a decline.' };
}
