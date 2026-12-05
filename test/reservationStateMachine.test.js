import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DomainError, ERROR_CODES } from '../src/domain/errors.js';
import {
  assertTransition,
  canTransition,
  FINAL_STATES,
  getAllowedTransitions,
  RESERVATION_STATES,
  TRANSITIONS,
} from '../src/domain/reservationStateMachine.js';

const ALL_STATES = Object.values(RESERVATION_STATES);

const ALLOWED_PAIRS = new Set([
  'pending->paid',
  'pending->cancelled',
  'paid->checked_in',
  'paid->refunded',
  'paid->cancelled',
]);

describe('Reservation state machine', () => {
  it('permits every allowed transition and rejects every illegal transition', () => {
    for (const from of ALL_STATES) {
      for (const to of ALL_STATES) {
        const key = `${from}->${to}`;
        if (ALLOWED_PAIRS.has(key)) {
          assert.equal(canTransition(from, to), true, `Expected ${key} to be allowed`);
          assert.doesNotThrow(() => assertTransition(from, to));
        } else {
          assert.equal(canTransition(from, to), false, `Expected ${key} to be illegal`);
          assert.throws(
            () => assertTransition(from, to),
            (err) =>
              err instanceof DomainError &&
              err.code === ERROR_CODES.INVALID_TRANSITION
          );
        }
      }
    }
  });

  it('treats cancelled, refunded, and checked_in as terminal states', () => {
    assert.deepEqual(FINAL_STATES, ['cancelled', 'refunded', 'checked_in']);

    for (const terminal of FINAL_STATES) {
      assert.deepEqual(TRANSITIONS[terminal], []);
      assert.deepEqual(getAllowedTransitions(terminal), []);

      for (const target of ALL_STATES) {
        assert.equal(canTransition(terminal, target), false);
        assert.throws(
          () => assertTransition(terminal, target),
          (err) =>
            err instanceof DomainError &&
            err.code === ERROR_CODES.INVALID_TRANSITION
        );
      }
    }
  });

  it('rejects unknown state names with INVALID_TRANSITION', () => {
    assert.equal(canTransition('archived', 'paid'), false);
    assert.equal(canTransition('pending', 'archived'), false);

    assert.throws(
      () => assertTransition('archived', 'paid'),
      (err) =>
        err instanceof DomainError && err.code === ERROR_CODES.INVALID_TRANSITION
    );
    assert.throws(
      () => assertTransition('pending', 'archived'),
      (err) =>
        err instanceof DomainError && err.code === ERROR_CODES.INVALID_TRANSITION
    );
    assert.throws(
      () => getAllowedTransitions('archived'),
      (err) =>
        err instanceof DomainError && err.code === ERROR_CODES.INVALID_TRANSITION
    );
  });
});
