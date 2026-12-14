import { DomainError } from '../domain/errors.js';
import { verifyTicketToken } from '../lib/ticketToken.js';

export function createCheckinService({ repository, ticketSecret, now = () => new Date() }) {
  if (!repository) throw new Error('A check-in repository is required.');

  return {
    async checkIn(eventId, code, staffUserId) {
      if ((eventId !== undefined && (typeof eventId !== 'string' || !eventId.trim())) ||
          typeof staffUserId !== 'string' || !staffUserId) {
        throw new DomainError('VALIDATION', 'Staff identity is required; an optional workshop ID must be valid.');
      }
      const payload = verifyTicketToken(code, { secret: ticketSecret, now: now() });
      if (!payload) throw new DomainError('INVALID', 'Ticket code is invalid.');

      const booking = await repository.findBookingByReference(payload.bookingReference);
      if (!booking) throw new DomainError('INVALID', 'Ticket code is invalid.');
      if (booking.status === 'cancelled' || booking.status === 'refunded') {
        throw new DomainError('INVALID', 'This booking is cancelled or refunded.');
      }
      if (!booking.paidAt || !['paid', 'checked_in'].includes(booking.status)) {
        throw new DomainError('INVALID', 'Ticket is not paid.');
      }
      if (eventId && booking.eventId !== eventId) {
        throw new DomainError('INVALID', 'Ticket is for a different event.');
      }
      if (!(await repository.isStaffAssignedToEvent(booking.eventId, staffUserId))) {
        throw new DomainError('FORBIDDEN', 'You are not assigned to this workshop.');
      }
      if (booking.status === 'checked_in') {
        throw new DomainError('DUPLICATE', 'Ticket has already been checked in.', {
          checkedAt: booking.checkedAt,
        });
      }

      const checkedAt = now().toISOString();
      const admitted = await repository.checkInBooking(booking.reference, checkedAt);
      if (!admitted) {
        const latest = await repository.findBookingByReference(booking.reference);
        throw new DomainError('DUPLICATE', 'Ticket has already been checked in.', {
          checkedAt: latest?.checkedAt,
        });
      }
      return {
        admitted: true,
        reference: booking.reference,
        eventId: booking.eventId,
        location: await repository.findLocation(booking.locationId),
        checkedAt,
      };
    },
  };
}
