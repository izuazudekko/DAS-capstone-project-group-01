



export const UNPAID_BOOKING_EXPIRY_MS = 15 * 60 * 1000;

export function unpaidBookingExpiresAt(createdAt) {
  const createdAtMs = new Date(createdAt).getTime();
  return Number.isFinite(createdAtMs) ? createdAtMs + UNPAID_BOOKING_EXPIRY_MS : NaN;
}
