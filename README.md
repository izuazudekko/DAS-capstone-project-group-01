# CraftLab workshop booking

CraftLab is a Node.js workshop discovery and booking platform. Organizers publish
multi-location workshops, attendees reserve ticket-tier seats and use a FIFO
waitlist, and assigned staff check in paid demo tickets. Inventory is stored in
SQLite and updated atomically to prevent overselling.

## Current features

- Public workshop search by title, venue, city, description and ticket category,
  with location, price, availability and sorting filters.
- Organizer event, location, ticket-tier and staff-assignment management.
- Attendee signup, login, booking, booking history and cancellation.
- A 15-minute pending booking payment window and 15-minute waitlist offer window.
- FIFO waitlist offers reserve the full requested quantity. Acceptance creates a
  linked pending booking and starts a fresh payment window.
- Time-based refunds: 100% at least 7 days before an event; 75% from 3 to less
  than 7 days; 50% from 1 to less than 3 days; 0% under 24 hours or after start.
- Simulated payment, signed QR ticket generation, and assigned-staff check-in.

Payments are **simulated only**. The demo tokens and checkout do not charge a
card, wallet, or other real payment method. Keep demo payment enabled only in a
dedicated demo environment.

## Technology and folders

- Node.js **22.13.0 or newer**, JavaScript ES modules, built-in `node:test`, and
  built-in `node:sqlite`.
- No third-party runtime dependencies. `package-lock.json` is retained for
  reproducible npm setup and CI.

```text
src/domain/       Pure rules, validation, state machines and refund/expiry policy
src/services/     Application use cases
src/repositories/ Memory and SQLite persistence adapters
src/db/           SQLite schema, connection and additive migrations
src/http/         HTTP app, routes, guards, headers and OpenAPI document
src/routes/       Authentication routes
src/lib/          Password, token, ticket, rate-limit and demo-payment helpers
public/           Browser pages, styles and JavaScript
scripts/          Seed, demo, oversell and benchmark commands
test/             Automated node:test suites
docs/             Architecture, API examples, milestone history and AI log
```

## Local setup

Install Node.js 22.13.0 or newer, clone the repository, then copy the example
environment file and install from the lockfile:

```sh
cp .env.example .env
npm ci
node --version
```

For a local run, put two different random values into `TOKEN_SECRET` and
`TICKET_SECRET` in `.env` (for example, generate each independently with
`openssl rand -hex 32`). Keep `.env` private and untracked. The built-in
development fallback is for local development only, not deployment.

Demo payment is disabled by default. To exercise the simulated checkout in a
dedicated local demo, set `DEMO_PAYMENTS_ENABLED=true` in `.env`. The
application has no real payment gateway; keep the flag disabled in any
production deployment.

### Environment variables

| Variable | Purpose | Default / requirement |
| --- | --- | --- |
| `TOKEN_SECRET` | Signs login bearer tokens | Required in production; at least 32 bytes |
| `TICKET_SECRET` | Signs QR ticket payloads | Required in production; at least 32 bytes and different from `TOKEN_SECRET` |
| `JWT_SECRET`, `SESSION_SECRET` | Legacy aliases for `TOKEN_SECRET` | Used only when higher-precedence auth secret variables are unset |
| `TICKET_TOKEN_SECRET` | Legacy alias for `TICKET_SECRET` | Used only when `TICKET_SECRET` is unset |
| `TOKEN_TTL_SECONDS` | Login token lifetime | Defaults to 3600; positive whole number |
| `NODE_ENV` | Runtime mode and production secret validation | Set to `production` when deployed |
| `PORT` | HTTP listen port | Defaults to 3000 |
| `HOST` | HTTP listen address | Defaults to `127.0.0.1`; hosted services commonly require `0.0.0.0` behind a proxy |
| `DB_PATH` | SQLite database path | Defaults to `data/craftlab.sqlite` in the project; use persistent storage in deployment |
| `TRUSTED_PROXY_IPS` | Comma-separated exact proxy IPs allowed to supply forwarded client IPs | Empty means use the direct connection only |
| `TRUST_RAILWAY_PROXY` | Trust Railway ingress `X-Real-IP` for rate-limit IP identity | `false`; set `true` only when public traffic reaches the app directly through Railway HTTP ingress |
| `DEMO_PAYMENTS_ENABLED` | Enables simulated checkout endpoint | Example defaults to `false`; set `true` only in a dedicated local/demo environment |

Generate independent high-entropy secrets for production and store them in the
hosting provider's secret manager. Do not commit `.env` or secrets. For example,
generate values locally with a cryptographic random generator; do not reuse the
example or test secrets.

The SQLite database is created and migrated automatically when the app opens
it. The Build 10 seed command only inserts the three sample workshops, their
locations, and ticket tiers when those stable IDs are absent. It does not create
accounts or update existing records. Public signup always creates attendees and
rejects organizer/staff roles.
Provision privileged accounts from a trusted local terminal or an authorized
Railway shell session with:

```sh
npm run provision-user -- organizer organizer@example.com
npm run provision-user -- staff staff@example.com
```

The command supports only the existing `attendee`, `organizer`, and `staff`
roles. It requires a TTY, prompts twice for a hidden password, and accepts no
password argument. Choose a unique password of at least eight characters. It
uses `DB_PATH` (or the normal default database path), initializes/migrates the
SQLite database, stores only the existing scrypt hash format, and refuses to
overwrite any email. It does not change roles on existing accounts. Do not run
this command in a public web interface or include passwords in command history.

## Run and verify

```sh
npm test                 # complete automated suite
npm start                # reads .env and starts the HTTP server
```

### Seed the Railway production database

Run this only from an authorized Railway shell attached to the service that
mounts the persistent volume at `/data`, after verifying that the target service
and volume are correct:

```sh
npm run seed:production -- --db-path /data/craftlab.sqlite --organizer-email organizer@example.com
```

Replace the example email with the email of an already provisioned organizer.
The command requires both arguments, accepts only the exact `/data/craftlab.sqlite`
path, requires that an existing regular database file is already there, and
refuses the local default or another path. It verifies that the organizer exists,
has the organizer role, and has a correctly formed existing scrypt password
hash. It never provisions an account and never prints credentials. The seed
inserts missing records only;
existing event, location, tier, booking, and ticket data is left in place. A
stable ID that contains different data causes the command to stop with an error.
Repeated runs are idempotent.

The command is deliberately unavailable as a local-default `npm run seed`
shortcut. Automated tests call the seed function using isolated temporary SQLite
files and do not connect to Railway.

The default database is under `data/`, which is ignored by Git. Set `DB_PATH` to
an isolated temporary file for a disposable run, or to a persistent local volume
for a hosted run. Back up the database consistently and test restoration. SQLite
deployment is intended for **one application instance** on persistent local
storage; do not share the file across replicas or place it on an unverified
network filesystem.

Default in-process rate limits are: login 10/minute/IP, signup 20 per 15
minutes/IP, check-in 10/minute/IP, booking 20/minute/IP and user, payment
10/minute/IP and user, and waitlist join 20/minute/IP and user. Authenticated
endpoints count both IP and user dimensions. Limits are configured in
application code, not through `.env`; counters are process-local and bounded to
10,000 keys. Railway's public HTTP ingress documents `X-Real-IP` as the
client's remote IP. Set `TRUST_RAILWAY_PROXY=true` only when requests arrive
directly through that ingress; this mode accepts only a syntactically valid
single IP in `X-Real-IP`, ignores `X-Forwarded-For`, and falls back to the socket
address for missing or malformed values. Ensure the app cannot be reached
directly by untrusted clients when enabling this setting, since the app cannot
independently authenticate the header source. Outside this explicit mode,
socket IP remains the default; the optional `TRUSTED_PROXY_IPS` allowlist keeps
its existing behavior for trusted proxies that supply `X-Forwarded-For`.

## Demonstration flow

1. Run `npm run seed`, then `npm start`.
2. Sign up as an attendee on `/login.html`. Use a separately provisioned
   organizer account to create and publish an event and ticket tier on
   `/organizer.html`.
3. Book from the public event page. The pending reservation holds seats for 15
   minutes.
4. For the simulated checkout, use demo PIN `1234` for approval or `0000` for a
   decline. A decline can be retried before the booking expires. Approval marks
   the booking paid and issues a signed ticket shown on `/tickets.html`.
5. To demonstrate waitlisting, fill a tier, join as an attendee, then make seats
   available through cancellation/expiry. The FIFO offer reserves the full
   requested quantity for 15 minutes. Accepting it creates a pending booking;
   pay that booking through the normal demo checkout.
6. Provision and assign a staff account to the event in the organizer view.
   Sign in as that staff member at `/checkin.html` and scan/enter the paid
   ticket code. Unassigned staff and repeat check-ins are rejected.

Detailed command-line examples are in [docs/api-examples.md](docs/api-examples.md).
The OpenAPI document is served at `/openapi.json`.

## Deployment status

CraftLab has **not been deployed**. Before deployment, configure HTTPS at the
hosting edge, strong independent production secrets, `NODE_ENV=production`,
`HOST=0.0.0.0`, Railway's injected `PORT`, `TRUST_RAILWAY_PROXY=true` for direct
Railway ingress, a persistent SQLite volume, restricted filesystem
permissions, protected backups and a restore procedure. Keep the demo-payment
flag disabled outside a dedicated demo environment. See the current
[architecture](docs/architecture.md) and [security checklist](docs/security-checklist.md).

## Historical milestones

`docs/build-1.md` through `docs/build-10.md` preserve milestone history. Build 10
is the current project structure; no later build number is introduced.
