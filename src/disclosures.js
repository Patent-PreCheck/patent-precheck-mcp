// Plain-language notices shown with CLI / MCP results.
// Not legal advice. Matches live product retention (see PRIVACY_TERMS.md).

export const CORPUS_SIZE_LABEL = '2,200,000+';

export const PRIVACY_RETENTION_NOTE =
  'Privacy: free scores process your text for the request only — we do not store the raw upload. ' +
  'We keep the email you gave, your consent, your IP address, and the score report. ' +
  'Paid Interactive Code Review keeps session text for 30 days, then deletes it. ' +
  'We do not use your submissions to train models. Hashed free-run metadata may be kept for abuse and funnel stats. See patentprecheck.com/privacy.';

export const DUTY_OF_DISCLOSURE_NOTE =
  'Duty of disclosure: if you file at the USPTO, you generally must disclose information material to patentability that you know of (37 CFR 1.56). ' +
  'The draft IDS below is a working list of references this tool surfaced — not a filed Information Disclosure Statement.';

export const FTO_NOTE =
  'This is a prior-art density and risk profile, not a freedom-to-operate / clearance opinion. ' +
  'A low collision score does not mean you can make, use, or sell without infringing others’ claims.';

export const COACHING_NOTE =
  'To improve a score before filing, thicken the technical description (how it works, alternatives, measured results). ' +
  'After you file, do not add new matter to that application.';

export const NOT_INVENTORSHIP_NOTE =
  'Human-conception and AI-assistance fields are secondary signals. They do not determine inventorship or who conceived the invention.';

export const PRIVILEGE_WARNING_NOTE =
  'A Patent PreCheck report is not attorney-client privileged just because you later email counsel or use “send to attorney.”';

/**
 * Form 892-style working list from surfaced prior art. Not a filed IDS.
 */
export function buildDraftIds(data) {
  const rows = [];
  const seen = new Set();
  const push = (item) => {
    if (!item) return;
    const title = typeof item === 'string' ? item : item.title || item.publication_number || '';
    const cite =
      (item && (item.publication_number || item.native_id || item.patent_number)) ||
      title ||
      '';
    const key = String(cite || title).trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    rows.push({
      cite: String(cite).trim() || '(untitled)',
      title: typeof item === 'string' ? item : item.title || '',
      source: (item && (item.source || item.source_id)) || '',
      url: (item && item.url) || '',
    });
  };
  const matches = Array.isArray(data && data.prior_art_matches) ? data.prior_art_matches : [];
  const teaser = Array.isArray(data && data.prior_art_teaser) ? data.prior_art_teaser : [];
  const extra = Array.isArray(data && data.draft_ids) ? data.draft_ids : [];
  matches.forEach(push);
  teaser.forEach(push);
  extra.forEach(push);
  return rows;
}

export function renderDraftIdsText(rows) {
  if (!rows || !rows.length) {
    return 'Draft IDS (working list, not filed): no references were surfaced on this run.';
  }
  const lines = [
    'Draft IDS (working list of surfaced references — not a filed USPTO IDS / Form 892):',
  ];
  rows.forEach((row, i) => {
    const bits = [row.cite, row.title && row.title !== row.cite ? row.title : '', row.source]
      .filter(Boolean)
      .join(' — ');
    lines.push(`  ${i + 1}. ${bits}`);
    if (row.url) lines.push(`     ${row.url}`);
  });
  return lines.join('\n');
}

export function renderDisclaimerBlock({ includeDuty = true } = {}) {
  const lines = [
    PRIVACY_RETENTION_NOTE,
    FTO_NOTE,
    COACHING_NOTE,
    NOT_INVENTORSHIP_NOTE,
    PRIVILEGE_WARNING_NOTE,
  ];
  if (includeDuty) lines.splice(1, 0, DUTY_OF_DISCLOSURE_NOTE);
  return lines.join('\n');
}
