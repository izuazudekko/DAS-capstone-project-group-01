// Build 8: expire unpaid bookings and return their seats.

const UNPAID_BOOKING_EXPIRY_MS = 15 * 60 * 1000; // 15 minutes

export function createExpiryService({ repository, now = () => new Date() }) {
  return {
    async expireUnpaidBookings() {
      const currentTime = now();
      const currentTimeMs = currentTime.getTime();
      const pendingBookings = await repository.listPendingBookings();
      const expiredBookings = [];

      for (const booking of pendingBookings) {
        const createdTime = new Date(booking.createdAt).getTime();

        if (!Number.isFinite(createdTime)) continue;

        const expiryTime = createdTime + UNPAID_BOOKING_EXPIRY_MS;

        if (currentTimeMs < expiryTime) continue;

        const expired = await repository.expirePendingBooking(
          booking,
          currentTime.toISOString(),
        );

        if (expired) {
          expiredBookings.push(expired);
        }
      }

      return expiredBookings;
    },
  };
}