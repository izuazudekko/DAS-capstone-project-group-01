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
  database.exec(readFileSync(SCHEMA_PATH, 'utf8'));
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
  };
  for (const [columnName, columnType] of Object.entries(bookingColumnTypes)) {
    if (!bookingColumns.some((column) => column.name === columnName)) {
      database.exec(`ALTER TABLE bookings ADD COLUMN ${columnName} ${columnType}`);
    }
  }
  return database;
}

export { DEFAULT_DB_PATH };
