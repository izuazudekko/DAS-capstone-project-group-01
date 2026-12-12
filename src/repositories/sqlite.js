import { openDatabase } from '../db/connection.js';

function eventFromRow(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    organizerId: row.organizer_id,
    title: row.title,
    city: row.city,
    venue: row.venue,
    startsAt: row.starts_at,
    status: row.status,
  };
}

function tierFromRow(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    eventId: row.event_id,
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
    tierId: row.tier_id,
    quantity: row.quantity,
    amountCents: row.amount_cents,
    status: row.status,
    createdAt: row.created_at,
    chargeId: row.charge_id ?? undefined,
    paidAt: row.paid_at ?? undefined,
    cancelledAt: row.cancelled_at ?? undefined,
    refundId: row.refund_id ?? undefined,
    refundedAt: row.refunded_at ?? undefined,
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
        `INSERT INTO events (id, organizer_id, title, city, venue, starts_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        event.id,
        event.organizerId,
        event.title,
        event.city,
        event.venue ?? '',
        event.startsAt,
        event.status,
      );
      return eventFromRow(db.prepare('SELECT * FROM events WHERE id = ?').get(event.id));
    },

    async findEvent(id) {
      return eventFromRow(db.prepare('SELECT * FROM events WHERE id = ?').get(id));
    },

    async updateEvent(event) {
      db.prepare(
        `UPDATE events
         SET title = ?, city = ?, venue = ?, starts_at = ?, status = ?
         WHERE id = ?`,
      ).run(event.title, event.city, event.venue ?? '', event.startsAt, event.status, event.id);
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

    async insertTier(tier) {
      db.prepare(
        `INSERT INTO ticket_tiers (id, event_id, name, price_cents, capacity, sold)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(tier.id, tier.eventId, tier.name, tier.priceCents, tier.capacity, tier.sold);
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
    async expirePendingBooking(booking, cancelledAt) {
      const expire = db.transaction(() => {
        const result = db.prepare(
          `UPDATE bookings
           SET status = 'cancelled', cancelled_at = ?
           WHERE reference = ? AND status = 'pending'`,
        ).run(cancelledAt, booking.reference);

        if (result.changes !== 1) {
          return undefined;
        }

        const released = db.prepare(
          `UPDATE ticket_tiers
           SET sold = sold - ?
           WHERE id = ? AND sold >= ?`,
        ).run(booking.quantity, booking.tierId, booking.quantity);

        if (released.changes !== 1) {
          throw new Error('Could not release seats for expired booking.');
        }

        return bookingFromRow(
          db.prepare('SELECT * FROM bookings WHERE reference = ?')
            .get(booking.reference),
        );
      });

      return expire();
    },

    async insertBooking(booking) {
      ensureUser(booking.userId);
      db.prepare(
      `INSERT INTO bookings (
      id, reference, user_id, event_id, tier_id, quantity,
      amount_cents, status, created_at, charge_id, paid_at, cancelled_at,
      refund_id, refunded_at
      ) VALUES (?, ?, ?,  ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        booking.id,
        booking.reference,
        booking.userId,
        booking.eventId,
        booking.tierId,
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

    async updateBooking(booking) {
      db.prepare(
        `UPDATE bookings
         SET status = ?, charge_id = ?, paid_at = ?, cancelled_at = ?,
             refund_id = ?, refunded_at = ?
         WHERE reference = ?`,
      ).run(
        booking.status,
        booking.chargeId ?? null,
        booking.paidAt ?? null,
        booking.cancelledAt ?? null,
        booking.refundId ?? null,
        booking.refundedAt ?? null,
        booking.reference,
      );
      return this.findBookingByReference(booking.reference);
    },
      async listPendingBookings() {
      return db
        .prepare("SELECT * FROM bookings WHERE status = 'pending' ORDER BY created_at ASC")
        .all()
        .map(bookingFromRow);
    },

    close() {
      db.close();
    },

    database: db,
  };
}
