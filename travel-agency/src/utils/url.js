// React Router treats `to` as a URL, so an attacker-controlled value such as
// `javascript:alert(1)` or `//evil.example` must never reach it. These helpers
// keep the tile props safe even if they are later populated from an API.
export const safeInternalPath = (path, fallback = '/') => {
  if (typeof path !== 'string') {
    return fallback;
  }

  const trimmed = path.trim();

  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }

  return trimmed;
};

export const safeImageUrl = (url, fallback = '') => {
  if (typeof url !== 'string' || url.trim() === '') {
    return fallback;
  }

  const trimmed = url.trim();

  try {
    const parsed = new URL(trimmed, window.location.origin);

    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
  } catch {
    // Fall through to the fallback below.
  }

  return fallback;
};
