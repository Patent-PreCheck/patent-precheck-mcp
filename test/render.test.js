import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  renderPillarsReference,
  renderScoreText,
  renderPriorArtText,
  renderRejectionPatternsText,
  renderLegalContextText,
  renderCorpusSearchText,
  renderCpcSuggestText,
  renderSessionStatusText,
  renderDeliverablesText,
  PILLARS,
  BANDS,
} from '../src/render.js';
import { SAMPLE_RESULT, SAMPLE_CORPUS_RESULT } from './helpers.js';

test('renderPillarsReference lists all five pillars and four bands', () => {
  const out = renderPillarsReference();
  for (const p of PILLARS) assert.ok(out.includes(p.label), `missing pillar ${p.label}`);
  for (const b of BANDS) assert.ok(out.includes(b.label), `missing band ${b.label}`);
  assert.match(out, /\u00a7101/); // statute symbols rendered
  assert.match(out, /Strong \/ Promising \/ Building \/ Concerning/);
  assert.doesNotMatch(out, /File Ready/);
});

test('renderScoreText renders band, score, held-back pillar, and opportunities', () => {
  const out = renderScoreText(SAMPLE_RESULT, { filename: 'widget.ts' });
  assert.match(out, /Patent PreCheck \u2014 widget\.ts/);
  assert.match(out, /prior-art density \/ risk profile 72\/100/);
  assert.match(out, /Promising/);
  assert.match(out, /Held back by: Novelty/);
  assert.match(out, /Filing readiness \(\u00a7112\): 65\/100  Close to ready/);
  assert.match(out, /Distributed Systems/);
  assert.match(out, /Document departures/);
  assert.match(out, /Prior art consulted: 42/);
  assert.match(out, /review-signup/); // upsell CTA present
  assert.match(out, /not attorney-client privileged/);
  assert.match(out, /do not determine inventorship/);
});

test('renderScoreText shows a §101 gate failure instead of a score', () => {
  const out = renderScoreText(
    { gate_passed: false, gate_reason: 'abstract idea with no inventive concept' },
    { filename: 'x.ts' },
  );
  assert.match(out, /NOT eligible patentable subject matter/);
  assert.match(out, /abstract idea/);
  assert.doesNotMatch(out, /prior-art density \/ risk profile \d+\/100/);
});

test('degraded prior_art_status with hits names a limited pool', () => {
  const out = renderPriorArtText(
    { ...SAMPLE_RESULT, prior_art_status: 'degraded', prior_art_match_count: 12 },
    { filename: 'widget.ts' },
  );
  assert.match(out, /Search status: degraded/);
  assert.match(out, /limited mode/);
  assert.match(out, /directional/);
  const score = renderScoreText(
    { ...SAMPLE_RESULT, prior_art_status: 'degraded', prior_art_match_count: 12 },
    { filename: 'widget.ts' },
  );
  assert.match(score, /limited mode/);
});

test('renderPriorArtText and renderRejectionPatternsText format agent insight fields', () => {
  const prior = renderPriorArtText(SAMPLE_RESULT, { filename: 'widget.ts', limit: 3 });
  assert.match(prior, /US1234567/);
  assert.match(prior, /similarity 72%/);
  const rej = renderRejectionPatternsText(SAMPLE_RESULT, { filename: 'widget.ts' });
  assert.match(rej, /Risk level: moderate/);
  assert.match(rej, /§103/);
  const legal = renderLegalContextText(SAMPLE_RESULT, { filename: 'widget.ts' });
  assert.match(legal, /CAFC guidance/);
});

test('renderScoreText reports how much was read', () => {
  const out = renderScoreText({
    ...SAMPLE_RESULT,
    analysis_excerpt: {
      statement: 'We read 4,200 of 12,000 characters you sent.',
      truncated: true,
    },
  });
  assert.match(out, /How much we read: We read 4,200 of 12,000 characters you sent\./);
});

test('renderPriorArtText and renderCorpusSearchText label named publications', () => {
  const prior = renderPriorArtText(
    {
      prior_art_match_count: 2,
      prior_art_matches: [
        { title: 'Neighbor', source: 'arxiv', similarity: 0.72 },
        {
          title: 'Named published application',
          source: 'USPTO published application',
          similarity: null,
          match_kind: 'exact_number',
        },
      ],
    },
    { filename: 'widget.ts' },
  );
  assert.match(prior, /named publication/);
  assert.doesNotMatch(prior, /similarity 0%/);
  const corpus = renderCorpusSearchText({
    technology_domain: 'mechanical',
    prior_art_match_count: 1,
    matches: [
      {
        title: 'Named published application',
        source: 'uspto-patentsview',
        similarity: null,
        match_kind: 'exact_number',
      },
    ],
  });
  assert.match(corpus, /named publication/);
});

test('renderScoreText degrades gracefully on empty/invalid input', () => {
  assert.equal(renderScoreText(null), 'No result.');
  const sparse = renderScoreText({ patentability_score: 50 }, {});
  assert.match(sparse, /prior-art density \/ risk profile 50\/100/);
});

test('renderCorpusSearchText, renderCpcSuggestText, and session/deliverable helpers', () => {
  const corpus = renderCorpusSearchText(SAMPLE_CORPUS_RESULT, { filename: 'limiter.ts' });
  assert.match(corpus, /Corpus search — limiter\.ts/);
  assert.match(corpus, /US1234567/);
  const named = renderCorpusSearchText(
    {
      technology_domain: 'general',
      prior_art_match_count: 16,
      matches: [
        ...Array.from({ length: 15 }, (_, i) => ({
          title: `Neighbor ${i}`,
          source: 'uspto-patentsview',
          similarity: 0.8,
        })),
        {
          title: 'US20090157257A1 — named publication',
          source: 'USPTO published application',
          similarity: null,
          match_kind: 'exact_number',
        },
      ],
    },
    { limit: 12 },
  );
  assert.match(named, /US20090157257A1/);
  assert.match(named, /named publication/);
  assert.doesNotMatch(named, /similarity 0%/);
  const cpc = renderCpcSuggestText({
    domain: 'networking',
    suggestions: [{ code: 'H04L47/00', label: 'Traffic control', confidence: 'high', reason: 'Primary domain: networking' }],
  });
  assert.match(cpc, /H04L47\/00/);
  const session = renderSessionStatusText({
    report_id: 'PPC-2026-06-15-ABCDE',
    state: 'active',
    review_mode: 'coach',
    session_editable: true,
    session_state: { patentability_score: 72 },
  });
  assert.match(session, /State: active/);
  assert.match(session, /72\/100/);
  const links = renderDeliverablesText({
    reportId: 'PPC-2026-06-15-ABCDE',
    sessionKey: 'secret',
    urls: { filing_packet: 'https://example.test/download' },
  });
  assert.match(links, /filing_packet/);
  assert.match(links, /example\.test/);
});
