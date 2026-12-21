# CraftLab Build 10 security and production checklist

This is a current status summary based on source and automated tests. “Tested”
means repository tests exercise the control; it is not a production assurance
or substitute for deployment configuration. The application has not been
deployed.

## Implemented in application code

- Passwords are stored as `scrypt` hashes; signed bearer tokens are verified
  for signature, algorithm and expiry.
- Public signup is attendee-only. Attendee booking operations are
  owner-scoped; organizer operations check event ownership; staff check-in
  requires event-specific assignment.
- SQL uses parameterized statements. SQLite booking, payment, refund,
  cancellation, check-in and waitlist inventory transitions use transactions
  and/or conditional state updates.
- Organizer-controlled tier names are rendered through safe DOM text
  assignment rather than HTML interpolation.
- Production authentication and ticket secrets must each be at least 32
  bytes, nonblank and different. Secret values are not included in validation
  errors.
- Login, signup, booking, payment, waitlist and check-in endpoints have
  in-process rate limits. Forwarded client IPs are used only when the direct
  peer is in the configured trusted-proxy list. Limiter state is bounded to
  10,000 keys and expires by window.
- Ticket payloads are signed; check-in validates ticket and event assignment
  and prevents repeat check-in. Responses include CSP and related security
  headers.
- Payment is simulated only; no real payment provider is integrated.

## Automated coverage present

- `test/securityStage3.test.js` covers organizer text rendering, production
  secret validation and rate-limit behavior.
- Authentication/API suites cover role enforcement, token handling, booking
  ownership, trusted proxy behavior and selected rate-limit cases.
- Ticket/check-in tests cover forged and duplicate ticket rejection, role and
  event scope, and concurrent check-in attempts.
- Booking and waitlist tests cover payment/refund claims, duplicate actions,
  expiry, inventory release and repository lifecycle behavior.

See the relevant test files for exact assertions. This list does not assert
that every possible race, hostile payload or deployment configuration is
covered.

## Outstanding application/documentation work

- No application-level personal-data retention or deletion workflow is
  documented or established by this checklist. Define retention, access,
  deletion and backup expiration before collecting real attendee data.
- The in-process rate limiter does not coordinate across multiple instances;
  current SQLite deployment guidance is single-instance.
- This checklist does not establish an external security assessment, incident
  response process or production monitoring configuration.

## Deployment-dependent controls

- Serve only behind correctly configured HTTPS; configure HSTS at the HTTPS
  edge after confirming the domain and TLS behavior.
- Set `NODE_ENV=production`, independent high-entropy 32-byte-or-longer
  `TOKEN_SECRET` and `TICKET_SECRET`, and store them in the platform secret
  manager. Do not reuse development values.
- Set exact trusted proxy IPs only when those proxy addresses are controlled
  and known. Otherwise leave `TRUSTED_PROXY_IPS` empty.
- Use one application instance with a persistent local SQLite volume, set
  `DB_PATH`, restrict database and backup file permissions, and test backup
  restoration. Do not assume shared/network storage is safe.
- Keep `DEMO_PAYMENTS_ENABLED=false` outside a dedicated demo environment.
- Establish host patching, dependency review, monitoring, backup retention,
  personal-data retention and incident procedures before deployment.
