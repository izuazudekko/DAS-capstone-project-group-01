// Build 8: expire unpaid bookings and return their seats.

import { unpaidBookingExpiresAt } from '../domain/bookingExpiry.js';

export function createExpiryService({ repository, now = () => new Date(), onSeatsReleased = async () => {} }) {
  return {
    async expireUnpaidBookings() {
      const currentTime = now();
      const currentTimeMs = currentTime.getTime();
      const pendingBookings = await repository.listPendingBookings();
      const expiredBookings = [];

      for (const booking of pendingBookings) {
        const expiryTime = unpaidBookingExpiresAt(booking.createdAt);
        if (!Number.isFinite(expiryTime)) continue;

        if (currentTimeMs < expiryTime) continue;

        const expired = await repository.expirePendingBooking(
          booking,
          currentTime.toISOString(),
        );

        if (expired) {
          expiredBookings.push(expired);
          await onSeatsReleased(booking.tierId);
        }
      }

      return expiredBookings;
    },
  };
}
