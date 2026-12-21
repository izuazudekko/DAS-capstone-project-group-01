export function securityHeaders({ production = process.env.NODE_ENV === 'production' } = {}) {
  const headers = {
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  };
  if (production) headers['Strict-Transport-Security'] = 'max-age=31536000';
  return Object.freeze(headers);
}

export function applySecurityHeaders(res, options) {
  const headers = securityHeaders(options);
  for (const [name, value] of Object.entries(headers)) {
    res.setHeader(name, value);
  }
}

export const getSecurityHeaders = securityHeaders;
