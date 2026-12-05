import { loadConfig } from './config.js';
import { createApp } from './http/app.js';

const config = loadConfig();
const { server } = createApp();

server.listen(config.port, config.host, () => {
  console.log(
    `CraftLab Workshop Booking server listening at http://${config.host}:${config.port}`
  );
});

function shutdown(signal) {
  console.log(`\nReceived ${signal}; shutting down CraftLab server...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
