// Standalone CPC hints for the published npm package (mirrors backend/patentability/cpc_suggest.js).
// Manufacture / process tokens must stay aligned with backend/shared/manufacture_process.js.

const DOMAIN_KEYWORDS = {
  ai_ml: ['neural', 'transformer', 'llm', 'model', 'training', 'embedding', 'prompt', 'token'],
  networking: ['protocol', 'tcp', 'packet', 'latency', 'rate limit', 'throttl', 'token bucket'],
  crypto: ['crypto', 'cipher', 'encrypt', 'hash', 'signature', 'merkle', 'zero-knowledge'],
  distributed: ['consensus', 'raft', 'distributed', 'replication', 'gossip', 'quorum'],
  data_systems: ['database', 'query', 'index', 'sql', 'transaction', 'cache', 'lsm'],
  ui_ux: ['render', 'ui', 'component', 'react', 'widget', 'layout'],
  compilers: ['compiler', 'parser', 'ast', 'lexer', 'bytecode'],
  security: ['auth', 'oauth', 'csrf', 'xss', 'sandbox', 'permission'],
};

const DOMAIN_CPC = {
  ai_ml: [
    { code: 'G06N', label: 'Computing arrangements based on specific computational models' },
    { code: 'G06N20/00', label: 'Machine learning' },
  ],
  networking: [
    { code: 'H04L', label: 'Transmission of digital information' },
    { code: 'H04L47/00', label: 'Traffic control; congestion management' },
  ],
  crypto: [
    { code: 'H04L9/00', label: 'Cryptographic mechanisms' },
    { code: 'G06F21/00', label: 'Security arrangements for protecting computers' },
  ],
  distributed: [
    { code: 'G06F9/50', label: 'Allocation of resources in distributed systems' },
    { code: 'G06F16/00', label: 'Information retrieval; database structures' },
  ],
  data_systems: [
    { code: 'G06F16/00', label: 'Information retrieval; database structures' },
    { code: 'G06F12/00', label: 'Caching; memory access' },
  ],
  ui_ux: [
    { code: 'G06F3/00', label: 'Input/output arrangements for transferring data' },
    { code: 'G06F9/44', label: 'Presentation of data; user interfaces' },
  ],
  compilers: [
    { code: 'G06F8/40', label: 'Translation of programs' },
    { code: 'G06F8/00', label: 'Arrangements for software engineering' },
  ],
  security: [
    { code: 'G06F21/00', label: 'Security arrangements for protecting computers' },
    { code: 'H04L9/00', label: 'Cryptographic mechanisms' },
  ],
  general: [
    { code: 'G06F', label: 'Electric digital data processing' },
    { code: 'G06Q', label: 'Data processing for commercial/financial/administrative purposes' },
    { code: 'H04L', label: 'Transmission of digital information' },
  ],
};

const PHYSICAL_KEYWORDS = [
  'pillow', 'pillowcase', 'garment', 'zipper', 'seam', 'fabric', 'textile',
  'woven', 'stretch panel', 'fitted sheet', 'article of manufacture',
];
const PROCESS_KEYWORDS = [
  'method of', 'process for', 'comprising the steps', 'the method comprises',
];
// Software patents are written as "a method of … comprising the steps".
// Treat that form as a physical process only when the text also recites making.
// Word-boundary tokens only — short stems (`cure`, `sew`, `assembl`, `casting`)
// are prefixes of ordinary software words (secure, assembler, broadcasting).
// `assemble` also skips a short determiner/adjective window before software
// nouns so "assembling a packet" is not treated as manufacture.
const MANUFACTURE_PATTERNS = [
  /\bassembl(?:e|ed|ing)\b(?!(?:\s+\w+){0,3}?\s+(?:bytecode|binaries|instructions?|opcodes?|tokens?|packets?|requests?|responses?|queries|query|source|code)\b)/,
  /\bmold(?:ed|ing|s)?\b/,
  /\bweld(?:ed|ing|s)?\b/,
  /\bsew(?:n|ing|s)?\b/,
  /\bserg(?:e|ed|ing|er)s?\b/,
  /\bcur(?:e|ed|ing|es)\b/,
  /\bextrud(?:e|ed|ing|es|er)\b|\bextrusion\b/,
  /\blaminat(?:e|ed|ing|ion|es)\b/,
  /\bhousing\b/,
  /\bfasteners?\b/,
  /\badhesives?\b/,
  /\binjection[- ]mold/,
  /\b(?:die[- ]cast(?:ing)?|sand[- ]cast(?:ing)?|metal cast(?:ing)?)\b/,
  /\bsinter(?:ed|ing|s)?\b/,
  /\bmachining\b/,
  /\bpress-fit\b/,
  /\bdie-cut\b/,
];
const PHYSICAL_CPC = [
  { code: 'A47G9/00', label: 'Bed-covers; pillows; sleeping bags' },
  { code: 'A47C', label: 'Chairs; sofas; beds' },
  { code: 'D06F', label: 'Laundering; drying; ironing; textile finishing' },
];
const PROCESS_CPC = [
  { code: 'B29C', label: 'Shaping or joining of plastics' },
  { code: 'D05B', label: 'Sewing' },
  { code: 'B31B', label: 'Making containers' },
];

function looksPhysical(text) {
  const lower = (text || '').toLowerCase();
  return PHYSICAL_KEYWORDS.some((k) => lower.includes(k));
}

function looksManufacture(text) {
  const lower = (text || '').toLowerCase();
  return looksPhysical(text) || MANUFACTURE_PATTERNS.some((re) => re.test(lower));
}

function looksProcess(text) {
  const lower = (text || '').toLowerCase();
  if (!PROCESS_KEYWORDS.some((k) => lower.includes(k))) return false;
  return looksManufacture(text);
}

function normalizeKind(raw) {
  const t = String(raw || '').trim().toLowerCase();
  if (t === 'software' || t === 'physical' || t === 'process' || t === 'unsure') return t;
  return 'unsure';
}

function classifyDomain(text) {
  const lower = (text || '').toLowerCase();
  const scores = {};
  for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORDS)) {
    scores[domain] = keywords.reduce((n, k) => n + (lower.includes(k) ? 1 : 0), 0);
  }
  const sorted = Object.entries(scores).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (!sorted.length) return { domain: 'general', hits: 0 };
  return { domain: sorted[0][0], hits: sorted[0][1] };
}

function heuristicConfidence(hits) {
  if (hits <= 1) return 'low';
  if (hits === 2) return 'medium';
  return 'high';
}

export function suggestCpcCodes(text, opts = {}) {
  const limit = Math.min(Math.max(Number(opts.limit) || 5, 1), 10);
  const input = typeof text === 'string' ? text.trim() : '';
  const kind = normalizeKind(opts.declaredKind || opts.invention_kind);
  const physical =
    kind === 'physical' || kind === 'process' || looksPhysical(input) || looksProcess(input);
  const forceSoftware = kind === 'software' && !looksPhysical(input) && !looksProcess(input);
  if (physical && !forceSoftware) {
    const rows = kind === 'process' || looksProcess(input)
      ? PROCESS_CPC.concat(PHYSICAL_CPC)
      : PHYSICAL_CPC;
    return {
      domain: 'physical',
      keyword_hits: 0,
      suggestions: rows.slice(0, limit).map((row) => ({
        ...row,
        confidence: 'medium',
        reason: kind === 'process' ? 'Process / method classification (heuristic)' : 'Physical article classification (heuristic)',
      })),
    };
  }
  const { domain, hits } = classifyDomain(input);
  const rows = DOMAIN_CPC[domain] || DOMAIN_CPC.general;
  const confidence = domain === 'general' ? 'low' : heuristicConfidence(hits);
  return {
    domain,
    keyword_hits: hits,
    suggestions: rows.slice(0, limit).map((row) => ({
      ...row,
      confidence,
      reason:
        hits <= 1
          ? `Weak keyword signal (${hits || 0} hit) for ${domain.replace(/_/g, ' ')} — not high confidence`
          : `Primary domain: ${domain.replace(/_/g, ' ')} (${hits} keyword hits)`,
    })),
  };
}
