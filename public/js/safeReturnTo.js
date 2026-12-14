export function safeInternalDestination(value, origin = 'https://craftlab.invalid') {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return null;
  try {
    const base = new URL(origin);
    const destination = new URL(value, base);
    if (destination.origin !== base.origin || !['http:', 'https:'].includes(destination.protocol)) return null;
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return null;
  }
}
