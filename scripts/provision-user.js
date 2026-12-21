import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { DEFAULT_DB_PATH } from '../src/db/connection.js';
import { hashPassword } from '../src/lib/password.js';

const ROLES = new Set(['attendee', 'organizer', 'staff']);

export function validateProvisioningInput(role, email, password) {
  if (!ROLES.has(role)) throw new Error('Role must be explicitly set to attendee, organizer, or staff.');
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    throw new Error('A valid email address is required.');
  }
  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
  return { role, email: email.trim().toLowerCase() };
}

export async function provisionAccount({ repository, role, email, password, name = null, now = () => new Date() }) {
  if (!repository) throw new Error('A repository is required.');
  const validated = validateProvisioningInput(role, email, password);
  if (await repository.findUserByEmail(validated.email)) {
    throw new Error('An account with that email already exists; provisioning never changes existing roles.');
  }
  const user = {
    id: randomUUID(), email: validated.email, name, role: validated.role,
    passwordHash: await hashPassword(password), createdAt: now().toISOString(),
  };
  try {
    await repository.insertUser(user);
  } catch (error) {
    if (String(error?.message ?? '').includes('UNIQUE')) {
      throw new Error('An account with that email already exists; provisioning never changes existing roles.');
    }
    throw error;
  }
  return { id: user.id, email: user.email, role: user.role };
}

async function readHidden(promptText) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Provisioning requires an interactive TTY so passwords are never echoed or piped.');
  process.stdout.write(promptText);
  const input = process.stdin;
  const wasRaw = input.isRaw;
  input.setRawMode(true);
  input.resume();
  input.setEncoding('utf8');
  return new Promise((resolveInput, reject) => {
    let value = '';
    const finish = (error) => {
      input.removeListener('data', onData);
      input.setRawMode(wasRaw ?? false);
      process.stdout.write('\n');
      if (error) reject(error); else resolveInput(value);
    };
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === '\u0003') return finish(new Error('Provisioning cancelled.'));
        if (char === '\r' || char === '\n') return finish();
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else if (char >= ' ') value += char;
      }
    };
    input.on('data', onData);
  });
}

async function main() {
  const [role, email, ...extra] = process.argv.slice(2);
  if (!role || !email || extra.length) throw new Error('Usage: npm run provision-user -- <attendee|organizer|staff> <email>');
  if (!ROLES.has(role)) throw new Error('Role must be explicitly set to attendee, organizer, or staff.');
  const password = await readHidden('Password (hidden): ');
  const confirmation = await readHidden('Confirm password (hidden): ');
  if (password !== confirmation) throw new Error('Passwords did not match.');
  const repository = createSqliteRepository({ dbPath: process.env.DB_PATH ?? DEFAULT_DB_PATH });
  try {
    const user = await provisionAccount({ repository, role, email, password });
    process.stdout.write(`Provisioned ${user.role} account ${user.email}.\n`);
  } finally {
    repository.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
}
