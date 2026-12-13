import { DomainError } from '../domain/errors.js';
import { newId } from '../domain/ids.js';
import { requireActor } from './eventService.js';

export function createWaitlistService({
  repository,
  offerTtlMs = 15 * 60 * 1000,
  now = () => new Date(),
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
      return repository.findWaitlistEntry(entryId);
    },

    async offerNext(tierId) {
      const tier = await repository.findTier(tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      const queue = await repository.listWaitlistForTier(tierId);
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
      if (!(await repository.acceptWaitlistEntry(entryId, userId))) {
        throw new DomainError('INVALID_STATE', 'This waitlist offer is unavailable');
      }
      return repository.findWaitlistEntry(entryId);
    },

    async expireOffers() {
      return repository.expireWaitlistEntries(now().toISOString());
    },
  };
}
