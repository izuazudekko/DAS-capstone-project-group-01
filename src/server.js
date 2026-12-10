import { loadAuthConfig, loadConfig } from './config.js';
import { createApp } from './http/app.js';
import { createSqliteRepository } from './repositories/sqlite.js';
import { DEFAULT_DB_PATH } from './db/connection.js';

const config = loadConfig();
const authConfig = loadAuthConfig();
const repository = createSqliteRepository({
  dbPath: process.env.DB_PATH ?? DEFAULT_DB_PATH,
});
const { server } = createApp({
  repository,
  ...authConfig,
});

server.listen(config.port, config.host, () => {
  console.log(
    `CraftLab Workshop Booking server listening at http://${config.host}:${config.port}`
  );
});

function shutdown(signal) {
  console.log(`\nReceived ${signal}; shutting down CraftLab server...`);
  server.close(() => {
    repository.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
