/**
 * Machine-readable error codes used across the booking domain.
 */
export const ERROR_CODES = Object.freeze({
  VALIDATION: 'VALIDATION',
  NOT_FOUND: 'NOT_FOUND',
  INVALID_STATE: 'INVALID_STATE',
  INVALID_TRANSITION: 'INVALID_TRANSITION',
  SOLD_OUT: 'SOLD_OUT',
  ALREADY_CANCELLED: 'ALREADY_CANCELLED',
  CONFLICT: 'CONFLICT',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  PAYMENT_DECLINED: 'PAYMENT_DECLINED',
  REFUND_FAILED: 'REFUND_FAILED',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  INVALID: 'INVALID',
  DUPLICATE: 'DUPLICATE',
});

/**
 * Typed domain error carrying a machine-readable code for callers and tests.
 */
export class DomainError extends Error {
  /**
   * @param {string} code - Machine-readable code from ERROR_CODES.
   * @param {string} message - Human-readable explanation of the failure.
   * @param {Record<string, unknown>} [details] - Optional structured context.
   */
  constructor(code, message, details = undefined) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}
