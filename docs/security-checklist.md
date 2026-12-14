# Build 9 security checklist

- [ ] Ticket QR payload contains only a booking reference and issued-at time.
- [ ] `TICKET_SECRET` is separate from login `TOKEN_SECRET` and is not committed.
- [ ] Ticket signatures use HMAC-SHA256 and verification uses constant-time comparison.
- [ ] Forged, cancelled, refunded, wrong-event and repeated tickets are rejected.
- [ ] Check-in changes a paid booking to `checked_in` with one atomic database update.
- [ ] Staff role and an event-specific assignment are required for `POST /api/checkin`.
- [ ] Login and check-in attempts are rate-limited by the connection IP, or by a configured trusted proxy chain.
- [ ] Responses include CSP, `X-Content-Type-Options`, and `Referrer-Policy`; page scripts are external.
- [ ] QR payloads contain no names, email addresses, or other personal data.
- [ ] Automated `npm test` runs on every push and pull request.
