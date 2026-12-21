import { loadAuthConfig, loadConfig, loadTicketConfig } from './config.js';
import { createApp } from './http/app.js';
import { createExpiryService } from './services/expiryService.js';
import { createSqliteRepository } from './repositories/sqlite.js';
import { DEFAULT_DB_PATH } from './db/connection.js';
import { createWaitlistService } from './services/waitlistService.js';

const config = loadConfig();
const authConfig = loadAuthConfig();
const ticketConfig = loadTicketConfig();
const repository = createSqliteRepository({
  dbPath: process.env.DB_PATH ?? DEFAULT_DB_PATH,
});
const { server } = createApp({
  repository,
  trustedProxyIps: process.env.TRUSTED_PROXY_IPS,
  demoPaymentsEnabled: process.env.DEMO_PAYMENTS_ENABLED === 'true',
  ...authConfig,
  ...ticketConfig,
});

const waitlistService = createWaitlistService({ repository });
const expiryService = createExpiryService({ repository, onSeatsReleased: (tierId) => waitlistService.offerNext(tierId) });

// Recover persisted expiries and any queue advancement interrupted by a prior
// process before accepting traffic. All decisions use the services' clocks.
await waitlistService.expireOffers();
await expiryService.expireUnpaidBookings();
await waitlistService.reconcileQueues();

const expiryTimer = setInterval(() => {
  expiryService.expireUnpaidBookings().catch((error) => {
    console.error('Booking expiry job failed:', error);
  });
  waitlistService.expireOffers().catch((error) => {
    console.error('Waitlist expiry job failed:', error);
  });
  waitlistService.reconcileQueues().catch((error) => {
    console.error('Waitlist queue reconciliation failed:', error);
  });
}, 60 * 1000);
server.listen(config.port, config.host, () => {
  console.log(
    `CraftLab Workshop Booking server listening at http://${config.host}:${config.port}`
  );
});

function shutdown(signal) {
  console.log(`\nReceived ${signal}; shutting down CraftLab server...`);
  clearInterval(expiryTimer);

  server.close(() => {
    repository.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
