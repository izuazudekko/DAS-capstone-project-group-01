import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const PROJECT_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const DEFAULT_DB_PATH = path.join(PROJECT_ROOT, 'data', 'craftlab.sqlite');
const SCHEMA_PATH = fileURLToPath(new URL('./schema.sql', import.meta.url));

export function openDatabase(dbPath = process.env.DB_PATH ?? DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const database = new DatabaseSync(dbPath);
  database.exec('PRAGMA foreign_keys = ON');
  try {
    // Run the additive Build 10 compatibility migration as one unit. If any
    // schema or data step fails, SQLite rolls the whole upgrade back.
    database.exec('BEGIN IMMEDIATE');
    database.exec(readFileSync(SCHEMA_PATH, 'utf8'));
    const tierColumns = database.prepare('PRAGMA table_info(ticket_tiers)').all();
    if (!tierColumns.some((column) => column.name === 'location_id')) {
      database.exec('ALTER TABLE ticket_tiers ADD COLUMN location_id TEXT REFERENCES event_locations(id)');
    }
    const bookingLocationColumns = database.prepare('PRAGMA table_info(bookings)').all();
    if (!bookingLocationColumns.some((column) => column.name === 'location_id')) {
      database.exec('ALTER TABLE bookings ADD COLUMN location_id TEXT REFERENCES event_locations(id)');
    }
    const events = database.prepare('SELECT * FROM events').all();
    const insertLocation = database.prepare(
      'INSERT INTO event_locations (id, event_id, state, city, venue) VALUES (?, ?, ?, ?, ?)',
    );
    for (const event of events) {
      const existing = database.prepare('SELECT id FROM event_locations WHERE event_id = ? ORDER BY rowid LIMIT 1').get(event.id);
      if (!existing) insertLocation.run(`legacy-${event.id}`, event.id, '', event.city, event.venue ?? '');
      const location = database.prepare('SELECT id FROM event_locations WHERE event_id = ? ORDER BY rowid LIMIT 1').get(event.id);
      database.prepare('UPDATE ticket_tiers SET location_id = ? WHERE event_id = ? AND location_id IS NULL').run(location.id, event.id);
      database.prepare('UPDATE bookings SET location_id = (SELECT location_id FROM ticket_tiers WHERE ticket_tiers.id = bookings.tier_id) WHERE event_id = ? AND location_id IS NULL').run(event.id);
    }
    database.exec('CREATE INDEX IF NOT EXISTS idx_ticket_tiers_location_id ON ticket_tiers(location_id)');
    database.exec('CREATE INDEX IF NOT EXISTS idx_bookings_location_id ON bookings(location_id)');
    const userColumns = database.prepare('PRAGMA table_info(users)').all();
    if (!userColumns.some((column) => column.name === 'password_hash')) {
      database.exec("ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''");
    }
    const eventColumns = database.prepare('PRAGMA table_info(events)').all();
    if (!eventColumns.some((column) => column.name === 'description')) {
      database.exec("ALTER TABLE events ADD COLUMN description TEXT NOT NULL DEFAULT ''");
    }
    const bookingColumns = database.prepare('PRAGMA table_info(bookings)').all();
    const bookingColumnTypes = {
      charge_id: 'TEXT',
      paid_at: 'TEXT',
      cancelled_at: 'TEXT',
      refund_id: 'TEXT',
      refunded_at: 'TEXT',
      checked_at: 'TEXT',
      payment_state: "TEXT NOT NULL DEFAULT 'idle' CHECK (payment_state IN ('idle', 'processing', 'refunding'))",
    };
    for (const [columnName, columnType] of Object.entries(bookingColumnTypes)) {
      if (!bookingColumns.some((column) => column.name === columnName)) {
        database.exec(`ALTER TABLE bookings ADD COLUMN ${columnName} ${columnType}`);
      }
    }
    const waitlistColumns = database.prepare('PRAGMA table_info(waitlist_entries)').all();
    if (!waitlistColumns.some((column) => column.name === 'booking_reference')) {
      database.exec('ALTER TABLE waitlist_entries ADD COLUMN booking_reference TEXT');
    }
    database.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_waitlist_entries_booking_reference ON waitlist_entries(booking_reference)');
    database.exec('COMMIT');
    return database;
  } catch (error) {
    try { database.exec('ROLLBACK'); } catch {}
    database.close();
    throw error;
  }
}

export { DEFAULT_DB_PATH };
