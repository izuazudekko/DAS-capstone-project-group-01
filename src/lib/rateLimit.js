export function createRateLimiter({ windowMs = 60_000, max = 10, maxKeys = 10_000, now = () => Date.now() } = {}) {
  const attempts = new Map();

  return {
    consume(key) {
      const current = now();
      for (const [trackedKey, tracked] of attempts) {
        if (tracked.resetAt <= current) attempts.delete(trackedKey);
      }
      const entry = attempts.get(key);
      if (!entry || entry.resetAt <= current) {
        if (!entry && attempts.size >= maxKeys) attempts.delete(attempts.keys().next().value);
        attempts.set(key, { count: 1, resetAt: current + windowMs });
        return { allowed: true, remaining: max - 1, resetAt: current + windowMs };
      }
      entry.count += 1;
      if (entry.count > max) {
        return { allowed: false, remaining: 0, resetAt: entry.resetAt };
      }
      return { allowed: true, remaining: max - entry.count, resetAt: entry.resetAt };
    },
    get trackedKeyCount() { return attempts.size; },
  };
}
