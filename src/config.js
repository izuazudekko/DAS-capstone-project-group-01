const DEFAULT_PORT = 3000;
const DEFAULT_HOST = '127.0.0.1';

/**
 * Reads runtime configuration from environment variables.
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{ port: number, host: string }}
 */
export function loadConfig(env = process.env) {
  const rawPort = env.PORT;
  let port = DEFAULT_PORT;

  if (rawPort !== undefined && rawPort.trim() !== '') {
    const parsed = Number(rawPort);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
      throw new Error(
        `Invalid PORT "${rawPort}". Expected an integer between 1 and 65535.`
      );
    }
    port = parsed;
  }

  const host =
    env.HOST !== undefined && env.HOST.trim() !== ''
      ? env.HOST.trim()
      : DEFAULT_HOST;

  return { port, host };
}
