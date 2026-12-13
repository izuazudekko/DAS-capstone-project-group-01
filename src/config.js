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

export function loadAuthConfig(env = process.env) {
  const tokenSecret = [
    env.TOKEN_SECRET,
    env.JWT_SECRET,
    env.SESSION_SECRET,
  ].find((value) => typeof value === 'string' && value.trim() !== '');
  if (env.NODE_ENV === 'production' && !tokenSecret) {
    throw new Error('TOKEN_SECRET must be set in production.');
  }

  const rawTtl = env.TOKEN_TTL_SECONDS;
  const tokenTtlSeconds =
    rawTtl === undefined || rawTtl.trim() === '' ? 60 * 60 : Number(rawTtl);
  if (!Number.isSafeInteger(tokenTtlSeconds) || tokenTtlSeconds < 1) {
    throw new Error('TOKEN_TTL_SECONDS must be a positive whole number.');
  }

  return { tokenSecret, tokenTtlSeconds };
}

export function loadTicketConfig(env = process.env) {
  const ticketSecret =
    env.TICKET_SECRET ??
    env.TICKET_TOKEN_SECRET;
  if (env.NODE_ENV === 'production' && !ticketSecret) {
    throw new Error('TICKET_SECRET must be set in production.');
  }
  const loginSecret = [
    env.TOKEN_SECRET,
    env.JWT_SECRET,
    env.SESSION_SECRET,
  ].find((value) => typeof value === 'string' && value.trim() !== '');
  if (env.NODE_ENV === 'production' && loginSecret && ticketSecret === loginSecret) {
    throw new Error('TICKET_SECRET must be different from TOKEN_SECRET.');
  }
  return { ticketSecret };
}
