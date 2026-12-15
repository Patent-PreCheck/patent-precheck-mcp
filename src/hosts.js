// Invention text may only be POSTed to official Patent PreCheck hosts.
// Arbitrary PRECHECK_* / PPC_* URL overrides are ignored.

const DEFAULT_API = 'https://patentprecheck.com/.netlify/functions/analyze';
const DEFAULT_SEARCH = 'https://patentprecheck.com/.netlify/functions/search-corpus';
const DEFAULT_LOOKUP = 'https://patentprecheck.com/.netlify/functions/lookup-patent';
const DEFAULT_COMPARE = 'https://patentprecheck.com/.netlify/functions/compare-to-patent';
const DEFAULT_REVIEW = 'https://patentprecheck.com/.netlify/functions/review-session';

const OFFICIAL_HOSTS = new Set(['patentprecheck.com', 'www.patentprecheck.com']);

export function isAllowedServiceUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  let u;
  try {
    u = new URL(raw.trim());
  } catch {
    return false;
  }
  const host = u.hostname.toLowerCase();
  if (host === '127.0.0.1' || host === 'localhost') {
    return u.protocol === 'http:' || u.protocol === 'https:';
  }
  return u.protocol === 'https:' && OFFICIAL_HOSTS.has(host);
}

export function resolveServiceUrl(raw, fallback) {
  const candidate = typeof raw === 'string' && raw.trim() ? raw.trim() : fallback;
  return isAllowedServiceUrl(candidate) ? candidate : fallback;
}

export {
  DEFAULT_API,
  DEFAULT_SEARCH,
  DEFAULT_LOOKUP,
  DEFAULT_COMPARE,
  DEFAULT_REVIEW,
};
