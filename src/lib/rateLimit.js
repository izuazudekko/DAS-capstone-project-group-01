export function createRateLimiter({ windowMs = 60_000, max = 10, now = () => Date.now() } = {}) {
  const attempts = new Map();

  return {
    consume(key) {
      const current = now();
      const entry = attempts.get(key);
      if (!entry || entry.resetAt <= current) {
        attempts.set(key, { count: 1, resetAt: current + windowMs });
        return { allowed: true, remaining: max - 1, resetAt: current + windowMs };
      }
      entry.count += 1;
      if (entry.count > max) {
        return { allowed: false, remaining: 0, resetAt: entry.resetAt };
      }
      return { allowed: true, remaining: max - entry.count, resetAt: entry.resetAt };
    },
  };
}
