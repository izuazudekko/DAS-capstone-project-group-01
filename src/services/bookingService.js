// Booking rules for the API: book, pay (mock), cancel.
//
// Overselling (Build 5): in Build 4 we read the tier, checked for room, and then
// saved `sold + quantity`. With an `await` between the read and the save, fifty
// requests could all read "1 seat left" and all succeed. Now the repository
// checks and takes the seats in one atomic step (`reserveSeats`), and the
// number of rows it changed tells us whether we won the seat.

import { assertTransition } from '../domain/bookingStateMachine.js';
import { DomainError } from '../domain/errors.js';
import { newId, newReference } from '../domain/ids.js';
import { requireQuantity, requireText, soldOutError } from '../domain/validation.js';
import { requireActor } from './eventService.js';
import { signTicketToken } from '../lib/ticketToken.js';
import { calculateRefund } from '../domain/refund.js';
import { unpaidBookingExpiresAt } from '../domain/bookingExpiry.js';

function toPublicBooking(booking) {
  const { id, userId, chargeId, paymentState, ...visible } = booking;
  return { ...visible, paymentStatus: booking.status === 'paid' || booking.status === 'checked_in' ? 'paid' : booking.status === 'refunded' ? 'refunded' : booking.status === 'pending' ? 'unpaid' : booking.status };
}

export function createBookingService({ repository, paymentGateway, ticketSecret, now = () => new Date(), onSeatsReleased = async () => {} }) {
  function withTicket(booking) {
    const publicBooking = toPublicBooking(booking);
    if (booking.status === 'paid' || booking.status === 'checked_in') {
      return {
        ...publicBooking,
        ticketCode: signTicketToken(booking.reference, { secret: ticketSecret, now: now() }),
      };
    }
    return publicBooking;
  }
  async function getOwnBooking(actorId, reference) {
    const booking = await repository.findBookingByReference(String(reference).toUpperCase());
    if (!booking) throw new DomainError('NOT_FOUND', 'Booking not found');
    if (booking.userId !== actorId) {
      throw new DomainError('NOT_FOUND', 'Booking not found');
    }
    return booking;
  }

  async function uniqueReference() {
    let reference;
    do {
      reference = newReference();
    } while (await repository.findBookingByReference(reference));
    return reference;
  }

  return {
    async book(actorId, input) {
      const userId = requireActor(actorId);
      if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        throw new DomainError('VALIDATION', 'Request body must be a JSON object');
      }
      const { tierId, quantity, locationId } = input;
      requireText(tierId, 'tierId');
      requireQuantity(quantity);

      const tier = await repository.findTier(tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      const selectedLocationId = locationId ?? tier.locationId;
      if (selectedLocationId !== tier.locationId) throw new DomainError('VALIDATION', 'Ticket category does not belong to the selected location');
      const event = await repository.findEvent(tier.eventId);
      if (!event || event.status !== 'published') {
        throw new DomainError('INVALID_STATE', 'This event is not open for booking');
      }

      // One atomic step decides who gets the seats. No check before it: a check
      // here would read a number that may already be out of date.
      if (!(await repository.reserveSeats(tierId, quantity))) {
        // Read again only to say how many seats are left in the message.
        throw soldOutError((await repository.findTier(tierId)) ?? tier);
      }

      const booking = {
        id: newId(),
        reference: await uniqueReference(),
        userId,
        eventId: event.id,
        tierId,
        locationId: selectedLocationId,
        quantity,
        amountCents: tier.priceCents * quantity,
        status: 'pending',
        createdAt: now().toISOString(),
      };
      let savedBooking;
      try {
        savedBooking = await repository.insertBooking(booking);
      } catch (error) {
        // The seats are ours but the booking was not saved: give them back.
        await repository.releaseSeats(tierId, quantity);
        throw error;
      }
      return { ...toPublicBooking(savedBooking), location: await repository.findLocation(selectedLocationId) };
    },

    // The caller's own bookings, newest first, each with enough about the event
    // and tier to show a ticket without another request.
    async listMine(actorId) {
      const bookings = await repository.listBookingsForUser(requireActor(actorId));
      return Promise.all(
        bookings.map(async (booking) => {
          const [event, tier] = await Promise.all([
            repository.findEvent(booking.eventId),
            repository.findTier(booking.tierId),
          ]);
          return {
            ...withTicket(booking),
            event: event && { title: event.title, city: event.city, venue: event.venue, startsAt: event.startsAt },
            location: await repository.findLocation(booking.locationId ?? tier?.locationId),
            tierName: tier?.name,
          };
        }),
      );
    },

    async getBooking(actorId, reference) {
      return withTicket(await getOwnBooking(requireActor(actorId), reference));
    },

    async pay(actorId, reference, input) {
      const userId = requireActor(actorId);
      let booking = await getOwnBooking(userId, reference);
      assertTransition(booking.status, 'paid');
      const expiryAt = unpaidBookingExpiresAt(booking.createdAt);
      if (!Number.isFinite(expiryAt) || now().getTime() >= expiryAt) {
        const expired = await repository.expirePendingBooking(booking, now().toISOString());
        if (expired) await onSeatsReleased(booking.tierId);
        throw new DomainError('INVALID_STATE', 'This reservation has expired and cannot be paid.');
      }
      const paymentToken = requireText(input?.paymentToken, 'paymentToken');
      if (!(await repository.claimPayment(booking.reference, userId))) {
        booking = await getOwnBooking(userId, reference);
        if (booking.status === 'pending' && booking.paymentState === 'processing') {
          throw new DomainError('INVALID_STATE', 'Payment is already being processed.');
        }
        assertTransition(booking.status, 'paid');
        throw new DomainError('INVALID_STATE', 'This booking is no longer available for payment.');
      }

      let charge;
      try {
        charge = await paymentGateway.charge({
          amountCents: booking.amountCents,
          paymentToken,
          idempotencyKey: booking.reference,
        });
      } catch (error) {
        await repository.releasePaymentClaim(booking.reference);
        throw error;
      }
      if (charge.status !== 'succeeded') {
        await repository.releasePaymentClaim(booking.reference);
        throw new DomainError('PAYMENT_DECLINED', 'The card was declined. Try another card.');
      }

      const paid = await repository.completePayment(booking.reference, charge.chargeId, now().toISOString());
      if (!paid) throw new DomainError('INVALID_STATE', 'Payment completed but booking state needs reconciliation.');
      return { ...withTicket(paid), location: await repository.findLocation(booking.locationId) };
    },

    async cancel(actorId, reference) {
      const userId = requireActor(actorId);
      let booking = await getOwnBooking(userId, reference);
      if (booking.status === 'pending') {
        assertTransition(booking.status, 'cancelled');
        const cancelled = await repository.cancelPendingBooking(
          booking.reference,
          userId,
          now().toISOString(),
        );
        if (cancelled) { await onSeatsReleased(booking.tierId); return toPublicBooking(cancelled); }
        booking = await getOwnBooking(userId, reference);
        if (booking.status === 'pending' && booking.paymentState === 'processing') {
          throw new DomainError('INVALID_STATE', 'This booking cannot be cancelled while payment is being processed.');
        }
        assertTransition(booking.status, 'cancelled');
        throw new DomainError('INVALID_STATE', 'This booking is no longer available for cancellation.');
      }

      if (booking.status === 'paid') {
        const event = await repository.findEvent(booking.eventId);
        const refundAmountCents = calculateRefund(booking.amountCents, event?.startsAt, now());
        if (refundAmountCents === 0) {
          assertTransition(booking.status, 'cancelled');
          const cancelled = await repository.cancelPaidBooking(booking.reference, userId, now().toISOString());
          if (cancelled) { await onSeatsReleased(booking.tierId); return toPublicBooking(cancelled); }
          throw new DomainError('INVALID_STATE', 'This booking is no longer available for cancellation.');
        }
        assertTransition(booking.status, 'refunded');
        if (!(await repository.claimRefund(booking.reference, userId))) {
          throw new DomainError('INVALID_STATE', 'A refund is already being processed for this booking.');
        }
        let refund;
        try {
          refund = await paymentGateway.refund({
            chargeId: booking.chargeId,
            amountCents: refundAmountCents,
            idempotencyKey: booking.reference,
          });
        } catch (error) {
          await repository.releaseRefundClaim(booking.reference);
          throw error;
        }
        if (refund.status !== 'succeeded') {
          await repository.releaseRefundClaim(booking.reference);
          throw new DomainError('REFUND_FAILED', 'The refund could not be processed. Please try again.');
        }
        const refunded = await repository.completeRefund(
          booking.reference,
          userId,
          refund.refundId,
          now().toISOString(),
        );
        if (!refunded) throw new DomainError('INVALID_STATE', 'Refund completed but booking state needs reconciliation.');
        await onSeatsReleased(booking.tierId);
        return toPublicBooking(refunded);
      }
      throw new DomainError('INVALID_STATE', 'This booking cannot be cancelled.');
    },
  };
}
