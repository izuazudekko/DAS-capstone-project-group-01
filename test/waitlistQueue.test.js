import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WaitlistQueue } from '../src/domain/waitlistQueue.js';

describe('WaitlistQueue', () => {
  it('starts empty and handles dequeue/peek safely', () => {
    const queue = new WaitlistQueue();
    assert.equal(queue.size, 0);
    assert.equal(queue.isEmpty(), true);
    assert.equal(queue.peek(), undefined);
    assert.equal(queue.dequeue(), undefined);
  });

  it('preserves strict FIFO ordering on enqueue and dequeue', () => {
    const queue = new WaitlistQueue();
    assert.equal(queue.enqueue({ name: 'Amina' }), 1);
    assert.equal(queue.enqueue({ name: 'Bola' }), 2);
    assert.equal(queue.enqueue({ name: 'Chidi' }), 3);

    assert.equal(queue.size, 3);
    assert.equal(queue.isEmpty(), false);
    assert.deepEqual(queue.peek(), { name: 'Amina' });

    assert.deepEqual(queue.dequeue(), { name: 'Amina' });
    assert.deepEqual(queue.dequeue(), { name: 'Bola' });
    assert.equal(queue.size, 1);
    assert.deepEqual(queue.peek(), { name: 'Chidi' });
    assert.deepEqual(queue.dequeue(), { name: 'Chidi' });

    assert.equal(queue.size, 0);
    assert.equal(queue.isEmpty(), true);
    assert.equal(queue.peek(), undefined);
    assert.equal(queue.dequeue(), undefined);
  });

  it('resets tail cleanly when emptied and accepts new entries afterwards', () => {
    const queue = new WaitlistQueue();
    queue.enqueue('first');
    assert.equal(queue.dequeue(), 'first');
    assert.equal(queue.size, 0);

    queue.enqueue('second');
    queue.enqueue('third');
    assert.equal(queue.size, 2);
    assert.equal(queue.peek(), 'second');
    assert.equal(queue.dequeue(), 'second');
    assert.equal(queue.dequeue(), 'third');
    assert.equal(queue.size, 0);
  });
});
