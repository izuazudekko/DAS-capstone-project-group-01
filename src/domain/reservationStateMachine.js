import { DomainError, ERROR_CODES } from './errors.js';

/**
 * Valid lifecycle states for a studio workshop reservation.
 */
export const RESERVATION_STATES = Object.freeze({
  PENDING: 'pending',
  PAID: 'paid',
  CANCELLED: 'cancelled',
  REFUNDED: 'refunded',
  CHECKED_IN: 'checked_in',
});

/**
 * Declarative transition table mapping each state to its permitted next states.
 * Terminal states map to empty arrays.
 */
export const TRANSITIONS = Object.freeze({
  [RESERVATION_STATES.PENDING]: Object.freeze([
    RESERVATION_STATES.PAID,
    RESERVATION_STATES.CANCELLED,
  ]),
  [RESERVATION_STATES.PAID]: Object.freeze([
    RESERVATION_STATES.CHECKED_IN,
    RESERVATION_STATES.REFUNDED,
    RESERVATION_STATES.CANCELLED,
  ]),
  [RESERVATION_STATES.CANCELLED]: Object.freeze([]),
  [RESERVATION_STATES.REFUNDED]: Object.freeze([]),
  [RESERVATION_STATES.CHECKED_IN]: Object.freeze([]),
});

export const FINAL_STATES = Object.freeze([
  RESERVATION_STATES.CANCELLED,
  RESERVATION_STATES.REFUNDED,
  RESERVATION_STATES.CHECKED_IN,
]);

/**
 * Checks whether moving from `fromState` to `toState` is allowed.
 * @param {string} fromState
 * @param {string} toState
 * @returns {boolean}
 */
export function canTransition(fromState, toState) {
  if (typeof fromState !== 'string' || typeof toState !== 'string') {
    return false;
  }
  const allowed = TRANSITIONS[fromState];
  if (!allowed) {
    return false;
  }
  return allowed.includes(toState);
}

/**
 * Enforces a state transition, throwing DomainError(INVALID_TRANSITION) if illegal.
 * @param {string} fromState
 * @param {string} toState
 */
export function assertTransition(fromState, toState) {
  if (!Object.hasOwn(TRANSITIONS, fromState)) {
    throw new DomainError(
      ERROR_CODES.INVALID_TRANSITION,
      `Unknown reservation state "${fromState}".`,
      { fromState, toState }
    );
  }

  if (!Object.hasOwn(TRANSITIONS, toState)) {
    throw new DomainError(
      ERROR_CODES.INVALID_TRANSITION,
      `Unknown target reservation state "${toState}".`,
      { fromState, toState }
    );
  }

  if (!canTransition(fromState, toState)) {
    const isTerminal = TRANSITIONS[fromState].length === 0;
    const reason = isTerminal
      ? `"${fromState}" is a final reservation state and cannot transition to "${toState}".`
      : `Cannot transition reservation from "${fromState}" to "${toState}".`;

    throw new DomainError(ERROR_CODES.INVALID_TRANSITION, reason, {
      fromState,
      toState,
    });
  }
}

/**
 * Returns the allowed next states for a given reservation state.
 * @param {string} state
 * @returns {string[]}
 */
export function getAllowedTransitions(state) {
  if (!Object.hasOwn(TRANSITIONS, state)) {
    throw new DomainError(
      ERROR_CODES.INVALID_TRANSITION,
      `Unknown reservation state "${state}".`
    );
  }
  return [...TRANSITIONS[state]];
}
