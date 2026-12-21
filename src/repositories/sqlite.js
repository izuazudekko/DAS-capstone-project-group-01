import { openDatabase } from '../db/connection.js';

function eventFromRow(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    organizerId: row.organizer_id,
    title: row.title,
    city: row.city,
    venue: row.venue,
    description: row.description ?? '',
    startsAt: row.starts_at,
    status: row.status,
  };
}

function tierFromRow(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    eventId: row.event_id,
    locationId: row.location_id ?? undefined,
    name: row.name,
    priceCents: row.price_cents,
    capacity: row.capacity,
    sold: row.sold,
  };
}

function bookingFromRow(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    reference: row.reference,
    userId: row.user_id,
    eventId: row.event_id,
    locationId: row.location_id ?? undefined,
    tierId: row.tier_id,
    quantity: row.quantity,
    amountCents: row.amount_cents,
    status: row.status,
    paymentState: row.payment_state ?? 'idle',
    createdAt: row.created_at,
    chargeId: row.charge_id ?? undefined,
    paidAt: row.paid_at ?? undefined,
    cancelledAt: row.cancelled_at ?? undefined,
    refundId: row.refund_id ?? undefined,
    refundedAt: row.refunded_at ?? undefined,
    checkedAt: row.checked_at ?? undefined,
  };
}

export function createSqliteRepository({ dbPath = ':memory:' } = {}) {
  const db = openDatabase(dbPath);

  function ensureUser(id, email = `${id}@local.invalid`) {
    db.prepare(
      'INSERT OR IGNORE INTO users (id, email, created_at) VALUES (?, ?, ?)',
    ).run(id, email, new Date().toISOString());
  }

  return {
    async insertUser(user) {
      db.prepare(
        `INSERT INTO users (id, email, name, role, password_hash, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        user.id,
        user.email,
        user.name ?? null,
        user.role ?? 'attendee',
        user.passwordHash ?? '',
        user.createdAt ?? new Date().toISOString(),
      );
      return this.findUserById(user.id);
    },

    async findUserByEmail(email) {
      const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
      if (!row) return undefined;
      return {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        passwordHash: row.password_hash,
        createdAt: row.created_at,
      };
    },

    async findUserById(id) {
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      if (!row) return undefined;
      return {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        passwordHash: row.password_hash,
        createdAt: row.created_at,
      };
    },

    async insertEvent(event) {
      ensureUser(event.organizerId);
      db.prepare(
        `INSERT INTO events (id, organizer_id, title, city, venue, description, starts_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        event.id,
        event.organizerId,
        event.title,
        event.city,
        event.venue ?? '',
        event.description ?? '',
        event.startsAt,
        event.status,
      );
      db.prepare('INSERT INTO event_locations (id, event_id, state, city, venue) VALUES (?, ?, ?, ?, ?)')
        .run(event.locationId ?? `legacy-${event.id}`, event.id, event.state ?? event.region ?? '', event.city, event.venue ?? '');
      return eventFromRow(db.prepare('SELECT * FROM events WHERE id = ?').get(event.id));
    },

    async insertLocation(location) {
      db.prepare('INSERT INTO event_locations (id, event_id, state, city, venue) VALUES (?, ?, ?, ?, ?)')
        .run(location.id, location.eventId, location.state, location.city, location.venue ?? '');
      return this.findLocation(location.id);
    },
    async findLocation(id) {
      const row = db.prepare('SELECT * FROM event_locations WHERE id = ?').get(id);
      return row && { id: row.id, eventId: row.event_id, state: row.state, city: row.city, venue: row.venue };
    },
    async updateLocation(location) {
      db.prepare('UPDATE event_locations SET state = ?, city = ?, venue = ? WHERE id = ?')
        .run(location.state, location.city, location.venue ?? '', location.id);
      return this.findLocation(location.id);
    },
    async listLocationsForEvent(eventId) {
      return db.prepare('SELECT * FROM event_locations WHERE event_id = ? ORDER BY rowid').all(eventId)
        .map((row) => ({ id: row.id, eventId: row.event_id, state: row.state, city: row.city, venue: row.venue }));
    },

    async findEvent(id) {
      return eventFromRow(db.prepare('SELECT * FROM events WHERE id = ?').get(id));
    },

    async updateEvent(event) {
      db.prepare(
        `UPDATE events
         SET title = ?, city = ?, venue = ?, description = ?, starts_at = ?, status = ?
         WHERE id = ?`,
      ).run(
        event.title,
        event.city,
        event.venue ?? '',
        event.description ?? '',
        event.startsAt,
        event.status,
        event.id,
      );
      return this.findEvent(event.id);
    },

    async listEvents() {
      return db.prepare('SELECT * FROM events').all().map(eventFromRow);
    },

    async listEventsByOrganizer(organizerId) {
      return db
        .prepare('SELECT * FROM events WHERE organizer_id = ?')
        .all(organizerId)
        .map(eventFromRow);
    },

    async assignStaffToEvent(eventId, staffUserId, assignedAt = new Date().toISOString()) {
      db.prepare(
        `INSERT INTO event_staff_assignments (event_id, staff_user_id, assigned_at)
         VALUES (?, ?, ?) ON CONFLICT(event_id, staff_user_id) DO NOTHING`,
      ).run(eventId, staffUserId, assignedAt);
      return this.isStaffAssignedToEvent(eventId, staffUserId);
    },
    async removeStaffFromEvent(eventId, staffUserId) {
      const result = db.prepare(
        'DELETE FROM event_staff_assignments WHERE event_id = ? AND staff_user_id = ?',
      ).run(eventId, staffUserId);
      return result.changes === 1;
    },
    async isStaffAssignedToEvent(eventId, staffUserId) {
      return Boolean(db.prepare(
        'SELECT 1 FROM event_staff_assignments WHERE event_id = ? AND staff_user_id = ?',
      ).get(eventId, staffUserId));
    },
    async listStaffForEvent(eventId) {
      return db.prepare(
        `SELECT users.id, users.email, users.name, event_staff_assignments.assigned_at
         FROM event_staff_assignments
         JOIN users ON users.id = event_staff_assignments.staff_user_id
         WHERE event_staff_assignments.event_id = ? ORDER BY users.email`,
      ).all(eventId).map((row) => ({
        id: row.id, email: row.email, name: row.name ?? null, assignedAt: row.assigned_at,
      }));
    },

    async insertTier(tier) {
      const location = tier.locationId
        ? await this.findLocation(tier.locationId)
        : (await this.listLocationsForEvent(tier.eventId))[0];
      if (!location || location.eventId !== tier.eventId) throw new Error('A valid workshop location is required for a ticket tier.');
      db.prepare(
        `INSERT INTO ticket_tiers (id, event_id, location_id, name, price_cents, capacity, sold)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(tier.id, tier.eventId, location.id, tier.name, tier.priceCents, tier.capacity, tier.sold);
      return tierFromRow(db.prepare('SELECT * FROM ticket_tiers WHERE id = ?').get(tier.id));
    },

    async findTier(id) {
      return tierFromRow(db.prepare('SELECT * FROM ticket_tiers WHERE id = ?').get(id));
    },

    async updateTier(tier) {
      db.prepare(
        'UPDATE ticket_tiers SET name = ?, price_cents = ?, capacity = ?, sold = ? WHERE id = ?',
      ).run(tier.name, tier.priceCents, tier.capacity, tier.sold, tier.id);
      return this.findTier(tier.id);
    },

    async listTiersForEvent(eventId) {
      return db
        .prepare('SELECT * FROM ticket_tiers WHERE event_id = ?')
        .all(eventId)
        .map(tierFromRow);
    },

    async listTiersForLocation(locationId) {
      return db.prepare('SELECT * FROM ticket_tiers WHERE location_id = ?').all(locationId).map(tierFromRow);
    },

    async reserveSeats(tierId, quantity) {
      const result = db.prepare(
        `UPDATE ticket_tiers
         SET sold = sold + ?
         WHERE id = ? AND sold + ? <= capacity`,
      ).run(quantity, tierId, quantity);
      return result.changes === 1;
    },

    async releaseSeats(tierId, quantity) {
      const result = db.prepare(
        `UPDATE ticket_tiers
         SET sold = sold - ?
         WHERE id = ? AND sold >= ?`,
      ).run(quantity, tierId, quantity);
      return result.changes === 1;
    },
    async claimPayment(reference, userId) {
      const result = db.prepare(
        `UPDATE bookings SET payment_state = 'processing'
         WHERE reference = ? AND user_id = ? AND status = 'pending' AND payment_state = 'idle'`,
      ).run(reference, userId);
      return result.changes === 1;
    },
    async releasePaymentClaim(reference) {
      const result = db.prepare(
        `UPDATE bookings SET payment_state = 'idle'
         WHERE reference = ? AND status = 'pending' AND payment_state = 'processing'`,
      ).run(reference);
      return result.changes === 1;
    },
    async completePayment(reference, chargeId, paidAt) {
      const result = db.prepare(
        `UPDATE bookings
         SET status = 'paid', charge_id = ?, paid_at = ?, payment_state = 'idle'
         WHERE reference = ? AND status = 'pending' AND payment_state = 'processing'`,
      ).run(chargeId, paidAt, reference);
      return result.changes === 1 ? this.findBookingByReference(reference) : undefined;
    },
    async cancelPendingBooking(reference, userId, cancelledAt) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const booking = db.prepare(
          `SELECT * FROM bookings
           WHERE reference = ? AND user_id = ? AND status = 'pending' AND payment_state = 'idle'`,
        ).get(reference, userId);
        if (!booking) {
          db.exec('ROLLBACK');
          return undefined;
        }
        const changed = db.prepare(
          `UPDATE bookings SET status = 'cancelled', cancelled_at = ?
           WHERE reference = ? AND user_id = ? AND status = 'pending' AND payment_state = 'idle'`,
        ).run(cancelledAt, reference, userId);
        if (changed.changes !== 1) {
          db.exec('ROLLBACK');
          return undefined;
        }
        const released = db.prepare(
          'UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?',
        ).run(booking.quantity, booking.tier_id, booking.quantity);
        if (released.changes !== 1) throw new Error('Could not release seats for cancelled booking.');
        const cancelled = bookingFromRow(db.prepare('SELECT * FROM bookings WHERE reference = ?').get(reference));
        db.exec('COMMIT');
        return cancelled;
      } catch (error) {
        try { db.exec('ROLLBACK'); } catch {}
        throw error;
      }
    },
    async cancelPaidBooking(reference, userId, cancelledAt) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const booking = db.prepare("SELECT * FROM bookings WHERE reference = ? AND user_id = ? AND status = 'paid' AND payment_state = 'idle'").get(reference, userId);
        if (!booking) { db.exec('ROLLBACK'); return undefined; }
        const changed = db.prepare("UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE reference = ? AND user_id = ? AND status = 'paid' AND payment_state = 'idle'").run(cancelledAt, reference, userId);
        if (changed.changes !== 1) { db.exec('ROLLBACK'); return undefined; }
        const released = db.prepare('UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?').run(booking.quantity, booking.tier_id, booking.quantity);
        if (released.changes !== 1) throw new Error('Could not release seats for cancelled booking.');
        const cancelled = bookingFromRow(db.prepare('SELECT * FROM bookings WHERE reference = ?').get(reference));
        db.exec('COMMIT');
        return cancelled;
      } catch (error) { try { db.exec('ROLLBACK'); } catch {} throw error; }
    },
    async claimRefund(reference, userId) {
      const result = db.prepare(
        `UPDATE bookings SET payment_state = 'refunding'
         WHERE reference = ? AND user_id = ? AND status = 'paid' AND payment_state = 'idle'`,
      ).run(reference, userId);
      return result.changes === 1;
    },
    async releaseRefundClaim(reference) {
      const result = db.prepare(
        `UPDATE bookings SET payment_state = 'idle'
         WHERE reference = ? AND status = 'paid' AND payment_state = 'refunding'`,
      ).run(reference);
      return result.changes === 1;
    },
    async completeRefund(reference, userId, refundId, refundedAt) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const booking = db.prepare(
          `SELECT * FROM bookings
           WHERE reference = ? AND user_id = ? AND status = 'paid' AND payment_state = 'refunding'`,
        ).get(reference, userId);
        if (!booking) {
          db.exec('ROLLBACK');
          return undefined;
        }
        const changed = db.prepare(
          `UPDATE bookings SET status = 'refunded', refund_id = ?, refunded_at = ?, payment_state = 'idle'
           WHERE reference = ? AND user_id = ? AND status = 'paid' AND payment_state = 'refunding'`,
        ).run(refundId, refundedAt, reference, userId);
        if (changed.changes !== 1) {
          db.exec('ROLLBACK');
          return undefined;
        }
        const released = db.prepare(
          'UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?',
        ).run(booking.quantity, booking.tier_id, booking.quantity);
        if (released.changes !== 1) throw new Error('Could not release seats for refunded booking.');
        const refunded = bookingFromRow(db.prepare('SELECT * FROM bookings WHERE reference = ?').get(reference));
        db.exec('COMMIT');
        return refunded;
      } catch (error) {
        try { db.exec('ROLLBACK'); } catch {}
        throw error;
      }
    },
    async expirePendingBooking(booking, cancelledAt) {
      try {
        db.exec('BEGIN');
        const result = db.prepare(
          `UPDATE bookings
           SET status = 'cancelled', cancelled_at = ?
           WHERE reference = ? AND status = 'pending' AND payment_state = 'idle'`,
        ).run(cancelledAt, booking.reference);

        if (result.changes !== 1) {
          db.exec('ROLLBACK');
          return undefined;
        }

        const released = db.prepare(
          `UPDATE ticket_tiers
           SET sold = sold - ?
           WHERE id = ? AND sold >= ?`,
        ).run(booking.quantity, booking.tierId, booking.quantity);

        if (released.changes !== 1) {
          db.exec('ROLLBACK');
          throw new Error('Could not release seats for expired booking.');
        }

        const expired = bookingFromRow(
          db.prepare('SELECT * FROM bookings WHERE reference = ?')
            .get(booking.reference),
        );
        db.exec('COMMIT');
        return expired;
      } catch (error) {
        try {
          db.exec('ROLLBACK');
        } catch {}
        throw error;
      }
    },

    async insertBooking(booking) {
      ensureUser(booking.userId);
      db.prepare(
      `INSERT INTO bookings (
      id, reference, user_id, event_id, tier_id, location_id, quantity,
      amount_cents, status, created_at, charge_id, paid_at, cancelled_at,
      refund_id, refunded_at
      ) VALUES (?, ?, ?,  ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        booking.id,
        booking.reference,
        booking.userId,
        booking.eventId,
        booking.tierId,
        booking.locationId ?? (await this.findTier(booking.tierId))?.locationId ?? null,
        booking.quantity,
        booking.amountCents,
        booking.status,
        booking.createdAt,
        booking.chargeId ?? null,
        booking.paidAt ?? null,
        booking.cancelledAt ?? null,
        booking.refundId ?? null,
        booking.refundedAt ?? null,
      );
      return this.findBookingByReference(booking.reference);
    },

       async findBookingByReference(reference) {
      return bookingFromRow(
        db.prepare('SELECT * FROM bookings WHERE reference = ?').get(reference),
      );
    },

    async listBookingsForUser(userId) {
      return db
        .prepare(
          'SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC',
        )
        .all(userId)
        .map(bookingFromRow);
    },
    async listBookingsForLocation(locationId) {
      return db.prepare('SELECT * FROM bookings WHERE location_id = ? ORDER BY created_at DESC').all(locationId).map(bookingFromRow);
    },

    async updateBooking(booking) {
      db.prepare(
        `UPDATE bookings
         SET status = ?, charge_id = ?, paid_at = ?, cancelled_at = ?,
             refund_id = ?, refunded_at = ?, checked_at = ?
         WHERE reference = ?`,
      ).run(
        booking.status,
        booking.chargeId ?? null,
        booking.paidAt ?? null,
        booking.cancelledAt ?? null,
        booking.refundId ?? null,
        booking.refundedAt ?? null,
        booking.checkedAt ?? null,
        booking.reference,
      );
      return this.findBookingByReference(booking.reference);
    },
    async checkInBooking(reference, checkedAt) {
      const result = db.prepare(
        `UPDATE bookings
         SET status = 'checked_in', checked_at = ?
         WHERE reference = ? AND status = 'paid' AND payment_state = 'idle'`,
      ).run(checkedAt, reference);
      return result.changes === 1;
    },
      async listPendingBookings() {
      return db
        .prepare("SELECT * FROM bookings WHERE status = 'pending' ORDER BY created_at ASC")
        .all()
        .map(bookingFromRow);
    },

      async insertWaitlistEntry(entry) {
        ensureUser(entry.userId);
        db.prepare(
          `INSERT INTO waitlist_entries
           (id, tier_id, event_id, user_id, quantity, status, created_at, offered_at, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          entry.id,
          entry.tierId,
          entry.eventId,
          entry.userId,
          entry.quantity,
          entry.status ?? 'waiting',
          entry.createdAt,
          entry.offeredAt ?? null,
          entry.expiresAt ?? null,
        );
        return this.findWaitlistEntry(entry.id);
      },

      async findWaitlistEntry(id) {
        const row = db.prepare('SELECT * FROM waitlist_entries WHERE id = ?').get(id);
        if (!row) return undefined;
        return {
          id: row.id,
          tierId: row.tier_id,
          eventId: row.event_id,
          userId: row.user_id,
          quantity: row.quantity,
          status: row.status,
          createdAt: row.created_at,
          offeredAt: row.offered_at ?? undefined,
          expiresAt: row.expires_at ?? undefined,
          bookingReference: row.booking_reference ?? undefined,
        };
      },

      async listWaitlistForUser(userId) {
        return db.prepare(
          'SELECT * FROM waitlist_entries WHERE user_id = ? ORDER BY created_at ASC',
        ).all(userId).map((row) => ({
          id: row.id,
          tierId: row.tier_id,
          eventId: row.event_id,
          userId: row.user_id,
          quantity: row.quantity,
          status: row.status,
          createdAt: row.created_at,
          offeredAt: row.offered_at ?? undefined,
          expiresAt: row.expires_at ?? undefined,
          bookingReference: row.booking_reference ?? undefined,
        }));
      },

      async listWaitlistForTier(tierId) {
        return db.prepare(
          `SELECT * FROM waitlist_entries
           WHERE tier_id = ? AND status IN ('waiting', 'offered')
           ORDER BY created_at ASC, id ASC`,
        ).all(tierId).map((row) => ({
          id: row.id,
          tierId: row.tier_id,
          eventId: row.event_id,
          userId: row.user_id,
          quantity: row.quantity,
          status: row.status,
          createdAt: row.created_at,
          offeredAt: row.offered_at ?? undefined,
          expiresAt: row.expires_at ?? undefined,
          bookingReference: row.booking_reference ?? undefined,
        }));
      },

      async cancelWaitlistEntry(id, userId) {
        db.exec('BEGIN IMMEDIATE');
        try {
        const row = db.prepare("SELECT * FROM waitlist_entries WHERE id = ? AND user_id = ? AND status IN ('waiting', 'offered')").get(id, userId);
        if (!row) { db.exec('ROLLBACK'); return false; }
        const changed = db.prepare("UPDATE waitlist_entries SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status IN ('waiting', 'offered')").run(id, userId);
        if (changed.changes !== 1) { db.exec('ROLLBACK'); return false; }
        if (row.status === 'offered') {
          const released = db.prepare('UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?').run(row.quantity, row.tier_id, row.quantity);
          if (released.changes !== 1) throw new Error('Could not release seats for cancelled waitlist offer.');
        }
        db.exec('COMMIT');
        return true;
        } catch (error) { try { db.exec('ROLLBACK'); } catch {} throw error; }
      },

      async offerWaitlistEntry(id, offeredAt, expiresAt) {
        db.exec('BEGIN IMMEDIATE');
        try {
          const entry = db.prepare("SELECT * FROM waitlist_entries WHERE id = ? AND status = 'waiting'").get(id);
          if (!entry) { db.exec('ROLLBACK'); return false; }
          const reserved = db.prepare('UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity').run(entry.quantity, entry.tier_id, entry.quantity);
          if (reserved.changes !== 1) { db.exec('ROLLBACK'); return false; }
          const changed = db.prepare("UPDATE waitlist_entries SET status = 'offered', offered_at = ?, expires_at = ? WHERE id = ? AND status = 'waiting'").run(offeredAt, expiresAt, id);
          if (changed.changes !== 1) { db.exec('ROLLBACK'); return false; }
          db.exec('COMMIT');
          return true;
        } catch (error) { try { db.exec('ROLLBACK'); } catch {} throw error; }
      },

      async acceptWaitlistEntry(id, userId, nowIso, booking) {
        try {
          db.exec('BEGIN IMMEDIATE');
          const row = db.prepare(
            `SELECT * FROM waitlist_entries
             WHERE id = ? AND user_id = ? AND status IN ('offered', 'accepted')`,
          ).get(id, userId);
          if (!row) {
            db.exec('COMMIT');
            return { status: 'unavailable' };
          }
          if (row.status === 'accepted' && row.booking_reference) {
            const existing = bookingFromRow(db.prepare('SELECT * FROM bookings WHERE reference = ?').get(row.booking_reference));
            db.exec('COMMIT');
            return existing ? { status: 'accepted', booking: existing, recovered: true } : { status: 'unavailable' };
          }
          if (row.expires_at && row.expires_at <= nowIso) {
            const expired = db.prepare("UPDATE waitlist_entries SET status = 'expired' WHERE id = ? AND user_id = ? AND status = 'offered'").run(id, userId);
            if (expired.changes === 1) {
              const released = db.prepare('UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?').run(row.quantity, row.tier_id, row.quantity);
              if (released.changes !== 1) throw new Error('Could not release seats for expired waitlist offer.');
            }
            db.exec('COMMIT');
            return { status: 'expired', tierId: row.tier_id };
          }
          db.prepare(`INSERT INTO bookings (id, reference, user_id, event_id, tier_id, location_id, quantity, amount_cents, status, created_at, charge_id, paid_at, cancelled_at, refund_id, refunded_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, NULL, NULL, NULL, NULL, NULL)`).run(
            booking.id, booking.reference, row.user_id, row.event_id, row.tier_id, booking.locationId ?? null,
            row.quantity, booking.amountCents, nowIso);
          const updated = db.prepare("UPDATE waitlist_entries SET status = 'accepted', booking_reference = ? WHERE id = ? AND user_id = ? AND status = 'offered' AND booking_reference IS NULL").run(booking.reference, id, userId);
          if (updated.changes !== 1) { db.exec('ROLLBACK'); return { status: 'unavailable' }; }
          db.exec('COMMIT');
          return { status: 'accepted', booking: bookingFromRow(db.prepare('SELECT * FROM bookings WHERE reference = ?').get(booking.reference)), recovered: false };
        } catch (error) {
          try { db.exec('ROLLBACK'); } catch {}
          throw error;
        }
      },

      async expireWaitlistEntries(nowIso) {
        db.exec('BEGIN');
        try {
          const rows = db.prepare("SELECT * FROM waitlist_entries WHERE status = 'offered' AND expires_at <= ? ORDER BY created_at, id").all(nowIso);
          const affectedTiers = [];
          for (const row of rows) {
            const expired = db.prepare("UPDATE waitlist_entries SET status = 'expired' WHERE id = ? AND status = 'offered'").run(row.id);
            if (expired.changes !== 1) continue;
            const released = db.prepare('UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?').run(row.quantity, row.tier_id, row.quantity);
            if (released.changes !== 1) throw new Error('Could not release seats for expired waitlist offer.');
            affectedTiers.push(row.tier_id);
          }
          db.exec('COMMIT');
          return affectedTiers;
        } catch (error) {
          try { db.exec('ROLLBACK'); } catch {}
          throw error;
        }
      },

      async listReconciliationTierIds() {
        return db.prepare(`SELECT t.id FROM ticket_tiers t
          WHERE t.sold < t.capacity
            AND EXISTS (SELECT 1 FROM waitlist_entries w WHERE w.tier_id = t.id AND w.status = 'waiting')
            AND NOT EXISTS (SELECT 1 FROM waitlist_entries w WHERE w.tier_id = t.id AND w.status = 'offered')
          ORDER BY t.id`).all().map((row) => row.id);
      },

    close() {
      db.close();
    },

    database: db,
  };
}
