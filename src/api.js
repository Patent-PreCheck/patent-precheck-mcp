// Thin client for the public Patent PreCheck analyze API.
//
// The MCP server / CLI never talks to the database or any LLM directly — it
// POSTs to the hosted endpoint, so an installing developer needs no API keys
// or secrets. The scoring engine, prior-art corpus, and source registry all
// stay server-side.

import { loadOrCreateClientId } from './client_id.js';
import {
  DEFAULT_API,
  DEFAULT_COMPARE,
  DEFAULT_LOOKUP,
  DEFAULT_REVIEW,
  DEFAULT_SEARCH,
  resolveServiceUrl,
} from './hosts.js';
import { stripSecrets } from './secrets.js';

const DEFAULT_SITE = 'https://patentprecheck.com';

// File-sending endpoints honor only official PPC hosts (or localhost for tests).
// PRECHECK_* / PPC_* overrides that point elsewhere are ignored.
export function apiUrl() {
  return resolveServiceUrl(process.env.PRECHECK_API_URL || process.env.PPC_API_URL, DEFAULT_API);
}

export function searchCorpusUrl() {
  return resolveServiceUrl(
    process.env.PRECHECK_SEARCH_URL || process.env.PPC_SEARCH_URL,
    DEFAULT_SEARCH,
  );
}

export function lookupPatentUrl() {
  return resolveServiceUrl(
    process.env.PRECHECK_LOOKUP_URL || process.env.PPC_LOOKUP_URL,
    DEFAULT_LOOKUP,
  );
}

export function compareToPatentUrl() {
  return resolveServiceUrl(
    process.env.PRECHECK_COMPARE_URL || process.env.PPC_COMPARE_URL,
    DEFAULT_COMPARE,
  );
}

export function reviewSessionUrl() {
  return resolveServiceUrl(
    process.env.PRECHECK_REVIEW_SESSION_URL || process.env.PPC_REVIEW_SESSION_URL,
    DEFAULT_REVIEW,
  );
}

export function functionsBaseUrl() {
  const analyze = apiUrl();
  return analyze.replace(/\/analyze$/, '');
}

export function downloadArtifactUrl({ reportId, artifact }) {
  const params = new URLSearchParams({
    report_id: reportId,
    artifact: artifact || 'filing_packet',
  });
  return `${functionsBaseUrl()}/download-artifact?${params.toString()}`;
}

export function siteUrl() {
  return process.env.PRECHECK_SITE_URL || process.env.PPC_SITE_URL || DEFAULT_SITE;
}

export function defaultTier() {
  return process.env.PRECHECK_TIER || process.env.PPC_TIER || 'free';
}

export function defaultAiAssistance() {
  return process.env.PRECHECK_AI_ASSISTANCE || process.env.PPC_AI_ASSISTANCE || 'assistant';
}

export const MIN_CODE_CHARS = 10;

// `callerHeaders` comes from the hosted endpoint and identifies its caller. A
// local install identifies itself with its saved client id.
function clientHeaders(callerHeaders) {
  return {
    'Content-Type': 'application/json',
    ...(callerHeaders || { 'x-ppc-client': loadOrCreateClientId() }),
  };
}

function prepareInventionText(code) {
  return stripSecrets(typeof code === 'string' ? code : '').text;
}

/**
 * Call the hosted analyze endpoint. A free score needs `email` plus
 * `agreeToEmails: true`; pass true only when that person has agreed.
 * @returns {Promise<{ok: boolean, status: number, data: any, error: string|null}>}
 */
export async function callAnalyze({
  code,
  filename,
  tier,
  aiAssistance,
  inventionKind,
  agentInsights = false,
  priorArtLimit,
  email,
  agreeToEmails,
  callerHeaders,
  timeoutMs = 60000,
} = {}) {
  if (typeof code !== 'string' || code.trim().length < MIN_CODE_CHARS) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: `Provide at least ${MIN_CODE_CHARS} characters of code or an invention description.`,
    };
  }

  const body = {
    code: prepareInventionText(code),
    filename: filename || 'invention.txt',
    tier: tier || defaultTier(),
    ai_assistance_declared: aiAssistance || defaultAiAssistance(),
    source: 'mcp',
  };
  if (email && agreeToEmails === true) {
    body.email = email;
    body.agree_to_emails = true;
  }
  if (inventionKind) body.invention_kind_declared = inventionKind;
  if (agentInsights) {
    body.agent_insights = true;
    if (Number.isFinite(Number(priorArtLimit))) {
      body.prior_art_limit = Math.min(Math.max(Number(priorArtLimit), 1), 15);
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(apiUrl(), {
      method: 'POST',
      headers: clientHeaders(callerHeaders),
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    const msg = err && err.name === 'AbortError' ? 'analyze request timed out' : err.message;
    return { ok: false, status: 0, data: null, error: `request failed: ${msg}` };
  }
  clearTimeout(timer);

  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: `non-JSON response (${res.status}): ${text.slice(0, 300)}`,
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      data,
      error: data.error || `analyze failed (HTTP ${res.status})`,
    };
  }

  return { ok: true, status: res.status, data, error: null };
}

/**
 * URL that starts a paid Interactive Code Review.
 *
 * Carries UTM attribution so signups that originate from the CLI / MCP tool are
 * distinguishable from organic web traffic in GA4 (utm_source=patent-precheck-mcp).
 * `medium` lets callers separate the CLI ("cli") from an AI agent ("ai-agent").
 */
export function reviewSignupUrl({ medium = 'cli', promo, access, reportId, email } = {}) {
  const params = new URLSearchParams({
    utm_source: 'patent-precheck-mcp',
    utm_medium: medium,
    utm_campaign: 'in-tool-precheck',
  });
  const rid = typeof reportId === 'string' ? reportId.trim() : '';
  if (rid) params.set('report_id', rid);
  const mail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (mail) params.set('email', mail);
  // Working access/promo tokens must not appear in the query string (logs,
  // Referer, history). Carry them in the fragment if a token is still needed.
  const token =
    (typeof access === 'string' ? access.trim() : '') ||
    (typeof promo === 'string' ? promo.trim() : '');
  const qs = params.toString();
  const base = `${siteUrl()}/review-signup${qs ? `?${qs}` : ''}`;
  if (!token) return base;
  return `${base}#access=${encodeURIComponent(token)}`;
}

async function postJson(url, body, { timeoutMs = 45000, extraHeaders = {}, callerHeaders } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { ...clientHeaders(callerHeaders), ...extraHeaders },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    const msg = err && err.name === 'AbortError' ? 'request timed out' : err.message;
    return { ok: false, status: 0, data: null, error: `request failed: ${msg}` };
  }
  clearTimeout(timer);

  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: `non-JSON response (${res.status}): ${text.slice(0, 300)}`,
    };
  }
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      data,
      error: data.error || `request failed (HTTP ${res.status})`,
    };
  }
  return { ok: true, status: res.status, data, error: null };
}

export async function callSearchCorpus({
  code,
  filename,
  tier: _ignoredTier,
  limit,
  inventionKind,
  callerHeaders,
  timeoutMs = 30000,
} = {}) {
  if (typeof code !== 'string' || code.trim().length < MIN_CODE_CHARS) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: `Provide at least ${MIN_CODE_CHARS} characters of code or an invention description.`,
    };
  }
  return postJson(
    searchCorpusUrl(),
    {
      code: prepareInventionText(code),
      filename: filename || 'invention.txt',
      // Public corpus search is always free-depth. `tier` is accepted for
      // compatibility but must not unlock paid retrieval without entitlements.
      tier: 'free',
      ...(Number.isFinite(Number(limit)) ? { limit: Number(limit) } : {}),
      ...(inventionKind ? { invention_kind_declared: inventionKind } : {}),
    },
    { timeoutMs, callerHeaders },
  );
}

export async function callLookupPatent({
  patentId,
  includeGrantText = true,
  callerHeaders,
  timeoutMs = 30000,
} = {}) {
  const id = typeof patentId === 'string' ? patentId.trim() : '';
  if (!id) {
    return { ok: false, status: 0, data: null, error: 'patent_id is required (e.g. US1234567B2).' };
  }
  return postJson(
    lookupPatentUrl(),
    { patent_id: id, include_grant_text: includeGrantText },
    { timeoutMs, callerHeaders },
  );
}

export async function callCompareToPatent({
  code,
  patentId,
  filename,
  callerHeaders,
  timeoutMs = 45000,
} = {}) {
  if (typeof code !== 'string' || code.trim().length < MIN_CODE_CHARS) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: `Provide at least ${MIN_CODE_CHARS} characters of code or an invention description.`,
    };
  }
  const id = typeof patentId === 'string' ? patentId.trim() : '';
  if (!id) {
    return { ok: false, status: 0, data: null, error: 'patent_id is required (e.g. US1234567B2).' };
  }
  return postJson(
    compareToPatentUrl(),
    {
      code: prepareInventionText(code),
      patent_id: id,
      filename: filename || 'invention.txt',
    },
    { timeoutMs, callerHeaders },
  );
}

export async function callReviewSession({
  action,
  reportId,
  sessionKey,
  callerHeaders,
  timeoutMs = 30000,
} = {}) {
  if (!reportId || !sessionKey) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: 'report_id and session_key are required.',
    };
  }
  return postJson(
    reviewSessionUrl(),
    {
      action: action || 'status',
      report_id: reportId,
      session_key: sessionKey,
    },
    { timeoutMs, callerHeaders, extraHeaders: { 'x-session-key': sessionKey } },
  );
}
