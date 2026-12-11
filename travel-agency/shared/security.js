export const DEFAULT_CHAT_API_URL = '/api/chat';

export const buildContentSecurityPolicy = (apiUrl = DEFAULT_CHAT_API_URL) => {
  const connectSources = ["'self'"];

  if (typeof apiUrl === 'string' && /^https?:\/\//i.test(apiUrl)) {
    try {
      const origin = new URL(apiUrl).origin;
      if (!connectSources.includes(origin)) {
        connectSources.push(origin);
      }
    } catch {
      // Ignore malformed URLs and fall back to same-origin only.
    }
  }

  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src ${connectSources.join(' ')}`,
    "media-src 'self' blob: https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
};

export const buildContentSecurityPolicyHeader = (apiUrl) =>
  `${buildContentSecurityPolicy(apiUrl)}; frame-ancestors 'none'`;

export const applySecurityHeaders = (res, csp) => {
  res.setHeader('Content-Security-Policy', csp);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
};
