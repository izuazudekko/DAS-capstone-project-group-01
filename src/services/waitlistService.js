import { DomainError } from '../domain/errors.js';
import { newId, newReference } from '../domain/ids.js';
import { requireActor } from './eventService.js';

export function createWaitlistService({
  repository,
  offerTtlMs = 15 * 60 * 1000,
  now = () => new Date(),
  onSeatsReleased = async () => {},
}) {
  return {
    async join(actorId, tierId, quantity = 1) {
      const userId = requireActor(actorId);
      if (!Number.isSafeInteger(quantity) || quantity < 1) {
        throw new DomainError('VALIDATION', 'Quantity must be a positive whole number.');
      }
      const tier = await repository.findTier(tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      const event = await repository.findEvent(tier.eventId);
      if (!event || event.status !== 'published') {
        throw new DomainError('INVALID_STATE', 'This event is not open for waitlist');
      }
      if (tier.sold + quantity <= tier.capacity) {
        throw new DomainError('CONFLICT', 'This tier has seats available');
      }

      const existing = await repository.listWaitlistForUser(userId);
      if (existing.some((entry) =>
        entry.tierId === tierId &&
        ['waiting', 'offered'].includes(entry.status))) {
        throw new DomainError('CONFLICT', 'You are already on this waitlist');
      }

      return repository.insertWaitlistEntry({
        id: newId(),
        tierId,
        eventId: event.id,
        userId,
        quantity,
        status: 'waiting',
        createdAt: now().toISOString(),
      });
    },

    async listMine(actorId) {
      return repository.listWaitlistForUser(requireActor(actorId));
    },

    async cancel(actorId, entryId) {
      const userId = requireActor(actorId);
      if (!(await repository.cancelWaitlistEntry(entryId, userId))) {
        throw new DomainError('NOT_FOUND', 'Waitlist entry not found');
      }
      const entry = await repository.findWaitlistEntry(entryId);
      if (entry?.tierId) await this.offerNext(entry.tierId);
      return entry;
    },

    async offerNext(tierId) {
      const tier = await repository.findTier(tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      const queue = await repository.listWaitlistForTier(tierId);
      if (queue.some((entry) => entry.status === 'offered')) return null;
      const next = queue.find((entry) => entry.status === 'waiting');
      if (!next) return null;
      const offeredAt = now();
      const expiresAt = new Date(offeredAt.getTime() + offerTtlMs);
      if (!(await repository.offerWaitlistEntry(next.id, offeredAt.toISOString(), expiresAt.toISOString()))) {
        return null;
      }
      return repository.findWaitlistEntry(next.id);
    },

    async accept(actorId, entryId) {
      const userId = requireActor(actorId);
      const entry = await repository.findWaitlistEntry(entryId);
      if (!entry || entry.userId !== userId) throw new DomainError('INVALID_STATE', 'This waitlist offer is unavailable');
      const tier = await repository.findTier(entry.tierId);
      const booking = { id: newId(), reference: newReference(), locationId: tier?.locationId, amountCents: (tier?.priceCents ?? 0) * entry.quantity };
      const result = await repository.acceptWaitlistEntry(entryId, userId, now().toISOString(), booking);
      if (result.status === 'expired') {
        await this.offerNext(result.tierId);
        throw new DomainError('INVALID_STATE', 'This waitlist offer is unavailable');
      }
      if (result.status !== 'accepted') throw new DomainError('INVALID_STATE', 'This waitlist offer is unavailable');
      return result.booking;
    },

    async expireOffers() {
      const tiers = await repository.expireWaitlistEntries(now().toISOString());
      for (const tierId of new Set(tiers)) await this.offerNext(tierId);
      return tiers.length;
    },

    async reconcileQueues() {
      const tierIds = await repository.listReconciliationTierIds();
      let offers = 0;
      for (const tierId of tierIds) if (await this.offerNext(tierId)) offers += 1;
      return offers;
    },
  };
}
