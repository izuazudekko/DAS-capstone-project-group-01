import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveDemoPayment } from '../public/js/mockPayment.js';

describe('Build 10 simulated payment form', () => {
  it('maps an approved demo card PIN to the existing success token only', () => {
    assert.deepEqual(resolveDemoPayment('demo-card', '1234'), {
      paymentToken: 'tok_success',
    });
  });

  it('maps a declined demo wallet PIN to the existing decline token only', () => {
    assert.deepEqual(resolveDemoPayment('demo-wallet', '0000'), {
      paymentToken: 'tok_declined',
    });
  });

  it('rejects invalid PINs and unsupported payment methods', () => {
    assert.match(resolveDemoPayment('demo-card', '9999').error, /Invalid demo PIN/);
    assert.match(resolveDemoPayment('demo-card', '12').error, /four-digit/);
    assert.match(resolveDemoPayment('real-card', '1234').error, /simulated payment method/);
  });
});
