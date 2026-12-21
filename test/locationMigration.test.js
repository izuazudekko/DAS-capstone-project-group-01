import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { openDatabase } from '../src/db/connection.js';

test('Build 10 database migration retains events, tiers, and bookings while backfilling locations', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'craftlab-location-migration-'));
  const dbPath = path.join(directory, 'build10.sqlite');
  let migrated;
  try {
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT, role TEXT NOT NULL DEFAULT 'attendee', password_hash TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
      CREATE TABLE events (id TEXT PRIMARY KEY, organizer_id TEXT NOT NULL, title TEXT NOT NULL, city TEXT NOT NULL, venue TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', starts_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft');
      CREATE TABLE ticket_tiers (id TEXT PRIMARY KEY, event_id TEXT NOT NULL, name TEXT NOT NULL, price_cents INTEGER NOT NULL, capacity INTEGER NOT NULL, sold INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE bookings (id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL, event_id TEXT NOT NULL, tier_id TEXT NOT NULL, quantity INTEGER NOT NULL, amount_cents INTEGER NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, charge_id TEXT, paid_at TEXT, cancelled_at TEXT, refund_id TEXT, refunded_at TEXT, checked_at TEXT);
      CREATE TABLE waitlist_entries (id TEXT PRIMARY KEY, tier_id TEXT NOT NULL, event_id TEXT NOT NULL, user_id TEXT NOT NULL, quantity INTEGER NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, offered_at TEXT, expires_at TEXT);
      INSERT INTO users VALUES ('org', 'org@example.com', 'Organizer', 'organizer', '', '2026-01-01');
      INSERT INTO users VALUES ('att', 'att@example.com', 'Attendee', 'attendee', '', '2026-01-01');
      INSERT INTO events VALUES ('event', 'org', 'Saved Build 10 Event', 'Lagos', 'Old venue', 'Old description', '2027-01-01T10:00:00Z', 'published');
      INSERT INTO ticket_tiers VALUES ('tier', 'event', 'Saved tier', 2500, 10, 3);
      INSERT INTO bookings VALUES ('booking', 'WK-ABCD-EFGH', 'att', 'event', 'tier', 2, 5000, 'paid', '2026-01-02', 'charge', '2026-01-02', NULL, NULL, NULL, NULL);
      INSERT INTO waitlist_entries VALUES ('legacy-waiter', 'tier', 'event', 'att', 1, 'waiting', '2026-01-03', NULL, NULL);
    `);
    legacy.close();

    migrated = openDatabase(dbPath);
    const event = migrated.prepare('SELECT title FROM events WHERE id = ?').get('event');
    const tier = migrated.prepare('SELECT price_cents, sold, location_id FROM ticket_tiers WHERE id = ?').get('tier');
    const booking = migrated.prepare('SELECT amount_cents, status, location_id, payment_state FROM bookings WHERE id = ?').get('booking');
    const location = migrated.prepare('SELECT event_id, city, venue FROM event_locations WHERE id = ?').get(tier.location_id);
    assert.equal(event.title, 'Saved Build 10 Event');
    assert.equal(tier.price_cents, 2500);
    assert.equal(tier.sold, 3);
    assert.equal(booking.amount_cents, 5000);
    assert.equal(booking.status, 'paid');
    assert.equal(booking.location_id, tier.location_id);
    assert.equal(booking.payment_state, 'idle');
    assert.equal(migrated.prepare('SELECT COUNT(*) AS count FROM event_staff_assignments').get().count, 0);
    assert.equal(migrated.prepare('PRAGMA table_info(waitlist_entries)').all().some((column) => column.name === 'booking_reference'), true);
    assert.equal(migrated.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'index' AND name = 'idx_waitlist_entries_booking_reference'").get().count, 1);
    assert.equal(migrated.prepare('SELECT status, booking_reference FROM waitlist_entries WHERE id = ?').get('legacy-waiter').status, 'waiting');
    assert.equal(location.event_id, 'event');
    assert.equal(location.city, 'Lagos');
    assert.equal(location.venue, 'Old venue');
    migrated.close();
    migrated = openDatabase(dbPath);
    assert.equal(migrated.prepare('SELECT amount_cents FROM bookings WHERE id = ?').get('booking').amount_cents, 5000);
    assert.equal(migrated.prepare('SELECT payment_state FROM bookings WHERE id = ?').get('booking').payment_state, 'idle');
  } finally {
    migrated?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
