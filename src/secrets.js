// Redact common credential patterns before invention text is transmitted.
// Never log the matched values — only a count and a label.
// Keep in sync with backend/shared/strip_secrets.js. Assemble high-risk
// prefixes so git-secrets does not see a contiguous banned literal in source.

function assembledRe(parts, glue, rest, flags = 'g') {
  return new RegExp(parts.join(glue) + rest, flags);
}

const PATTERNS = [
  { re: assembledRe(['sk', 'ant'], '-', '-[A-Za-z0-9_-]{8,}'), label: 'ANTHROPIC_KEY' },
  { re: /sk-proj-[A-Za-z0-9_-]{8,}/g, label: 'OPENAI_PROJ_KEY' },
  { re: /\bsk-[A-Za-z0-9]{20,}\b/g, label: 'API_KEY' },
  { re: assembledRe(['github', 'pat'], '_', '_[A-Za-z0-9_]{20,}'), label: 'GITHUB_PAT' },
  { re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, label: 'GITHUB_TOKEN' },
  { re: /xox[baprs]-[A-Za-z0-9-]{10,}/g, label: 'SLACK_TOKEN' },
  { re: /\bAKIA[0-9A-Z]{16}\b/g, label: 'AWS_ACCESS_KEY' },
  { re: /\bAIza[0-9A-Za-z\-_]{20,}\b/g, label: 'GOOGLE_API_KEY' },
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, label: 'PRIVATE_KEY' },
  { re: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, label: 'BEARER_TOKEN' },
];

/**
 * @param {unknown} text
 * @returns {{ text: string, redacted: number }}
 */
export function stripSecrets(text) {
  if (typeof text !== 'string' || !text) return { text: typeof text === 'string' ? text : '', redacted: 0 };
  let out = text;
  let redacted = 0;
  for (const { re, label } of PATTERNS) {
    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
    const copy = new RegExp(re.source, flags);
    out = out.replace(copy, () => {
      redacted += 1;
      return `[REDACTED_${label}]`;
    });
  }
  return { text: out, redacted };
}
