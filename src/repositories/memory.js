// Build 4: a repository that keeps everything in memory.
// It only reads and writes. Every rule lives in the services.
// Build 5 adds src/repositories/sqlite.js with the same async methods. The
// server uses SQLite; this one stays for fast tests and comparison.
//
// Records are copied in and out, so a caller can never change stored data by
// editing an object it was handed. That is how a real database behaves too.

const copy = (record) => (record === undefined ? undefined : structuredClone(record));

export function createMemoryRepository() {
  const users = new Map(); // userId -> user
  const events = new Map(); // eventId -> event
  const tiers = new Map(); // tierId -> tier
  const locations = new Map(); // locationId -> location
  const bookings = new Map(); // reference -> booking  (O(1) lookup by reference)
  const staffAssignments = new Map(); // eventId -> Set<staffUserId>

  return {
    async insertUser(user) {
      if ([...users.values()].some((existing) => existing.email === user.email)) {
        throw new Error('UNIQUE constraint failed: users.email');
      }
      users.set(user.id, copy(user));
      return copy(user);
    },
    async findUserByEmail(email) {
      return copy([...users.values()].find((user) => user.email === email));
    },
    async findUserById(id) {
      return copy(users.get(id));
    },

    async insertEvent(event) {
      events.set(event.id, copy(event));
      const location = { id: event.locationId ?? `legacy-${event.id}`, eventId: event.id, state: event.state ?? event.region ?? '', city: event.city, venue: event.venue ?? '' };
      locations.set(location.id, location);
      return copy(event);
    },
    async insertLocation(location) { locations.set(location.id, copy(location)); return copy(location); },
    async findLocation(id) { return copy(locations.get(id)); },
    async updateLocation(location) { locations.set(location.id, copy(location)); return copy(location); },
    async listLocationsForEvent(eventId) { return [...locations.values()].filter((location) => location.eventId === eventId).map(copy); },
    async findEvent(id) {
      return copy(events.get(id));
    },
    async updateEvent(event) {
      events.set(event.id, copy(event));
      return copy(event);
    },
    async listEvents() {
      return [...events.values()].map(copy);
    },
    async listEventsByOrganizer(organizerId) {
      return [...events.values()].filter((event) => event.organizerId === organizerId).map(copy);
    },
    async assignStaffToEvent(eventId, staffUserId, assignedAt = new Date().toISOString()) {
      const staff = staffAssignments.get(eventId) ?? new Map();
      if (!staff.has(staffUserId)) staff.set(staffUserId, assignedAt);
      staffAssignments.set(eventId, staff);
      return true;
    },
    async removeStaffFromEvent(eventId, staffUserId) {
      return staffAssignments.get(eventId)?.delete(staffUserId) ?? false;
    },
    async isStaffAssignedToEvent(eventId, staffUserId) {
      return staffAssignments.get(eventId)?.has(staffUserId) ?? false;
    },
    async listStaffForEvent(eventId) {
      return [...(staffAssignments.get(eventId) ?? new Map())].map(([id, assignedAt]) => {
        const user = users.get(id);
        return { id, email: user?.email, name: user?.name ?? null, assignedAt };
      });
    },

    async insertTier(tier) {
      if (tier.eventId === undefined && tier.locationId === undefined) {
        tiers.set(tier.id, copy(tier));
        return copy(tier);
      }
      const location = tier.locationId ? locations.get(tier.locationId) : [...locations.values()].find((item) => item.eventId === tier.eventId);
      if (!location || location.eventId !== tier.eventId) throw new Error('A valid workshop location is required for a ticket tier.');
      const saved = { ...tier, locationId: location.id };
      tiers.set(tier.id, copy(saved));
      return copy(saved);
    },
    async findTier(id) {
      return copy(tiers.get(id));
    },
    async updateTier(tier) {
      tiers.set(tier.id, copy(tier));
      return copy(tier);
    },
    async listTiersForEvent(eventId) {
      return [...tiers.values()].filter((tier) => tier.eventId === eventId).map(copy);
    },
    async listTiersForLocation(locationId) { return [...tiers.values()].filter((tier) => tier.locationId === locationId).map(copy); },

    // The same contract as sqlite.js: check and take the seats in one step.
    // There is no `await` between the check and the change, and JavaScript
    // runs one piece of code at a time, so no other request can get in between.
    async reserveSeats(tierId, quantity) {
      const tier = tiers.get(tierId);
      if (!tier || tier.sold + quantity > tier.capacity) return false;
      tier.sold += quantity;
      return true;
    },
    async releaseSeats(tierId, quantity) {
      const tier = tiers.get(tierId);
      if (!tier || tier.sold < quantity) return false;
      tier.sold -= quantity;
      return true;
    },
    async expirePendingBooking(booking, cancelledAt) {
      const existing = bookings.get(booking.reference);

      // Only expire a booking that is still pending.
      if (!existing || existing.status !== 'pending' || existing.paymentState !== 'idle') {
        return undefined;
      }

      const tier = tiers.get(existing.tierId);

      if (!tier || tier.sold < existing.quantity) {
        throw new Error('Could not release seats for expired booking.');
      }

      // Cancel the booking and return its seats.
      tier.sold -= existing.quantity;

      const expired = {
        ...existing,
        status: 'cancelled',
        cancelledAt,
      };

      bookings.set(existing.reference, expired);

      return copy(expired);
    },

    async insertBooking(booking) {
      const locationId = booking.locationId ?? tiers.get(booking.tierId)?.locationId;
      const saved = { ...booking, locationId, paymentState: booking.paymentState ?? 'idle' };
      bookings.set(booking.reference, copy(saved));
      return copy(saved);
    },
    async findBookingByReference(reference) {
      return copy(bookings.get(reference));
    },
    async listBookingsForUser(userId) {
      // Newest first, the same order as sqlite.js.
      return [...bookings.values()].filter((booking) => booking.userId === userId).reverse().map(copy);
    },
    async listBookingsForLocation(locationId) {
      return [...bookings.values()].filter((booking) => booking.locationId === locationId).reverse().map(copy);
    },
    async listPendingBookings() {
      return [...bookings.values()]
        .filter((booking) => booking.status === 'pending')
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map(copy);
    },
    async updateBooking(booking) {
      bookings.set(booking.reference, copy(booking));
      return copy(booking);
    },
    async claimPayment(reference, userId) {
      const booking = bookings.get(reference);
      if (!booking || booking.userId !== userId || booking.status !== 'pending' || booking.paymentState !== 'idle') return false;
      booking.paymentState = 'processing';
      return true;
    },
    async releasePaymentClaim(reference) {
      const booking = bookings.get(reference);
      if (!booking || booking.status !== 'pending' || booking.paymentState !== 'processing') return false;
      booking.paymentState = 'idle';
      return true;
    },
    async completePayment(reference, chargeId, paidAt) {
      const booking = bookings.get(reference);
      if (!booking || booking.status !== 'pending' || booking.paymentState !== 'processing') return undefined;
      Object.assign(booking, { status: 'paid', chargeId, paidAt, paymentState: 'idle' });
      return copy(booking);
    },
    async cancelPendingBooking(reference, userId, cancelledAt) {
      const booking = bookings.get(reference);
      if (!booking || booking.userId !== userId || booking.status !== 'pending' || booking.paymentState !== 'idle') return undefined;
      const tier = tiers.get(booking.tierId);
      if (!tier || tier.sold < booking.quantity) throw new Error('Could not release seats for cancelled booking.');
      tier.sold -= booking.quantity;
      Object.assign(booking, { status: 'cancelled', cancelledAt });
      return copy(booking);
    },
    async claimRefund(reference, userId) {
      const booking = bookings.get(reference);
      if (!booking || booking.userId !== userId || booking.status !== 'paid' || booking.paymentState !== 'idle') return false;
      booking.paymentState = 'refunding';
      return true;
    },
    async releaseRefundClaim(reference) {
      const booking = bookings.get(reference);
      if (!booking || booking.status !== 'paid' || booking.paymentState !== 'refunding') return false;
      booking.paymentState = 'idle';
      return true;
    },
    async completeRefund(reference, userId, refundId, refundedAt) {
      const booking = bookings.get(reference);
      if (!booking || booking.userId !== userId || booking.status !== 'paid' || booking.paymentState !== 'refunding') return undefined;
      const tier = tiers.get(booking.tierId);
      if (!tier || tier.sold < booking.quantity) throw new Error('Could not release seats for refunded booking.');
      tier.sold -= booking.quantity;
      Object.assign(booking, { status: 'refunded', refundId, refundedAt, paymentState: 'idle' });
      return copy(booking);
    },

    close() {},
  };
}
