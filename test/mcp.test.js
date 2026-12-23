import { test } from 'node:test';
import assert from 'node:assert/strict';

import { startStub, runMcp, SAMPLE_CORPUS_RESULT, SAMPLE_RESULT } from './helpers.js';
import { suggestCpcCodes } from '../src/cpc_suggest.js';

const INIT = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'test', version: '1' },
  },
};

const LONG_INPUT =
  'A novel distributed rate limiter using a probabilistic sketch to bound memory ' +
  'while reconciling per-key counts via gossip every 50ms across a cluster.';

const CONSENT = { email: 'inventor@example.com', agree_to_emails: true };

function byId(responses, id) {
  return responses.find((r) => r.id === id);
}

test('MCP server initializes and lists all tools', async () => {
  const { responses } = await runMcp([INIT, { jsonrpc: '2.0', id: 2, method: 'tools/list' }]);
  const init = byId(responses, 1);
  assert.equal(init.result.serverInfo.name, 'patent-precheck');

  const list = byId(responses, 2);
  const names = list.result.tools.map((t) => t.name).sort();
  assert.deepEqual(names, [
    'precheck_compare_to_patent',
    'precheck_cpc_suggest',
    'precheck_deliverables',
    'precheck_legal_context',
    'precheck_lookup_patent',
    'precheck_pillars',
    'precheck_prior_art',
    'precheck_rejection_patterns',
    'precheck_score',
    'precheck_search_corpus',
    'precheck_session_status',
    'precheck_start_review',
  ]);
});

test('precheck_score tool returns a summary plus raw JSON', async () => {
  const stub = await startStub();
  try {
    const { responses } = await runMcp(
      [
        INIT,
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: {
            name: 'precheck_score',
            arguments: { code: LONG_INPUT, confirm_upload: true, ...CONSENT },
          },
        },
      ],
      { env: { PRECHECK_API_URL: stub.url, PRECHECK_SITE_URL: 'https://example.test' } },
    );
    const res = byId(responses, 3);
    assert.ok(res.result, 'expected a tool result');
    assert.ok(!res.result.isError, 'should not be an error');
    const texts = res.result.content.map((c) => c.text).join('\n');
    assert.match(texts, /prior-art density \/ risk profile 72\/100/);
    assert.match(texts, /Raw result JSON/);
    assert.equal(stub.requests.length, 1);
  } finally {
    await stub.close();
  }
});

test('precheck_score refuses to upload without confirm_upload', async () => {
  const stub = await startStub();
  try {
    const { responses } = await runMcp(
      [
        INIT,
        {
          jsonrpc: '2.0',
          id: 21,
          method: 'tools/call',
          params: { name: 'precheck_score', arguments: { code: LONG_INPUT } },
        },
      ],
      { env: { PRECHECK_API_URL: stub.url } },
    );
    const res = byId(responses, 21);
    assert.equal(res.result.isError, true);
    assert.match(res.result.content[0].text, /confirm_upload/);
    assert.match(res.result.content[0].text, /Size:/);
    assert.match(res.result.content[0].text, /agree_to_emails: true/, 'both asks come together');
    assert.equal(stub.requests.length, 0);
  } finally {
    await stub.close();
  }
});

test('precheck_score returns an isError result for too-short input (no network)', async () => {
  const { responses } = await runMcp([
    INIT,
    {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'precheck_score', arguments: { code: 'short' } },
    },
  ]);
  const res = byId(responses, 4);
  assert.equal(res.result.isError, true);
  assert.match(res.result.content[0].text, /at least 10 characters/);
});

test('precheck_pillars returns the reference without a network call', async () => {
  const { responses } = await runMcp([
    INIT,
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'precheck_pillars', arguments: {} } },
  ]);
  const res = byId(responses, 5);
  assert.match(res.result.content[0].text, /Pillars:/);
});

test('precheck_start_review returns the attributed signup URL', async () => {
  const { responses } = await runMcp(
    [
      INIT,
      {
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: { name: 'precheck_start_review', arguments: { promo: 'YOUR_ACCESS_CODE' } },
      },
    ],
    { env: { PRECHECK_SITE_URL: 'https://example.test' } },
  );
  const res = byId(responses, 6);
  assert.match(res.result.content[0].text, /example\.test\/review-signup/);
  assert.match(res.result.content[0].text, /access=YOUR_ACCESS_CODE/);
  assert.match(res.result.content[0].text, /utm_medium=ai-agent/);
});

test('precheck_prior_art returns formatted matches', async () => {
  const stub = await startStub();
  try {
    const { responses } = await runMcp(
      [
        INIT,
        {
          jsonrpc: '2.0',
          id: 7,
          method: 'tools/call',
          params: {
            name: 'precheck_prior_art',
            arguments: { code: LONG_INPUT, limit: 3, confirm_upload: true, ...CONSENT },
          },
        },
      ],
      { env: { PRECHECK_API_URL: stub.url, PRECHECK_SITE_URL: 'https://example.test' } },
    );
    const res = byId(responses, 7);
    assert.ok(!res.result.isError);
    assert.match(res.result.content[0].text, /Prior art/);
    assert.match(res.result.content[0].text, /US1234567/);
    assert.equal(stub.requests.length, 1);
    assert.equal(stub.requests[0].body.agent_insights, true);
    assert.equal(stub.requests[0].body.prior_art_limit, 3);
  } finally {
    await stub.close();
  }
});

test('precheck_rejection_patterns returns risk summary', async () => {
  const stub = await startStub();
  try {
    const { responses } = await runMcp(
      [
        INIT,
        {
          jsonrpc: '2.0',
          id: 8,
          method: 'tools/call',
          params: {
            name: 'precheck_rejection_patterns',
            arguments: { code: LONG_INPUT, confirm_upload: true, ...CONSENT },
          },
        },
      ],
      { env: { PRECHECK_API_URL: stub.url } },
    );
    const res = byId(responses, 8);
    assert.match(res.result.content[0].text, /Risk level: moderate/);
    assert.match(res.result.content[0].text, /§103/);
  } finally {
    await stub.close();
  }
});

test('suggestCpcCodes keeps an undeclared manufacturing method in process classes', () => {
  const result = suggestCpcCodes(
    'A method of assembling a molded housing component comprising the steps of aligning an index pin and curing the model.',
    { limit: 4 },
  );
  assert.equal(result.domain, 'physical');
  assert.ok(result.suggestions.some((s) => /^(B29C|D05B|B31B)/.test(s.code)));
  assert.ok(result.suggestions.every((s) => !/^(G06|H04)/.test(s.code)));
});

test('suggestCpcCodes still maps a software method claim to computing classes', () => {
  const result = suggestCpcCodes(
    'A method of rate limiting TCP packets comprising the steps of token bucket refill and gossip reconciliation.',
    { limit: 4 },
  );
  assert.ok(result.suggestions.some((s) => /^(H04L|G06F)/.test(s.code)));
  assert.ok(result.suggestions.every((s) => !/^(B29C|D05B|B31B)/.test(s.code)));
});

test('suggestCpcCodes maps a training-model method claim to computing, not sewing', () => {
  const result = suggestCpcCodes(
    'A method of training a model comprising the steps of hashing a token index and caching the query signature.',
    { limit: 4 },
  );
  assert.ok(result.suggestions.some((s) => /^(G06|H04)/.test(s.code)));
  assert.ok(result.suggestions.every((s) => !/^(B29C|D05B|B31B)/.test(s.code)));
});

test('suggestCpcCodes keeps a software click on a making method in process classes', () => {
  const result = suggestCpcCodes(
    'A method of assembling a molded housing comprising the steps of curing an adhesive.',
    { limit: 4, declaredKind: 'software' },
  );
  assert.equal(result.domain, 'physical');
  assert.ok(result.suggestions.some((s) => /^(B29C|D05B|B31B)/.test(s.code)));
  assert.ok(result.suggestions.every((s) => !/^(G06|H04)/.test(s.code)));
});

test('suggestCpcCodes does not treat software wording as manufacture stems', () => {
  const claims = [
    'A method of authenticating a request comprising the steps of verifying a secure token.',
    'A method of sanitizing input comprising the steps of detecting an injection attack.',
    'A method of broadcasting a packet comprising the steps of hashing a signature.',
    'A method of compiling source comprising the steps of assembling bytecode.',
    'A method of compiling source comprising the steps of assembling the bytecode.',
    'A method of routing traffic comprising the steps of assembling a packet.',
    'A method of forecasting demand comprising the steps of caching a query.',
    'A method of type casting a value comprising the steps of indexing a token.',
  ];
  for (const claim of claims) {
    const result = suggestCpcCodes(claim, { limit: 4 });
    assert.ok(
      result.suggestions.some((s) => /^(G06|H04)/.test(s.code)),
      `expected computing CPC for: ${claim}`,
    );
    assert.ok(
      result.suggestions.every((s) => !/^(B29C|D05B|B31B)/.test(s.code)),
      `unexpected process CPC for: ${claim}`,
    );
  }
});

test('precheck_cpc_suggest keeps software method claims in computing classes', async () => {
  const { responses } = await runMcp([
    INIT,
    {
      jsonrpc: '2.0',
      id: 19,
      method: 'tools/call',
      params: {
        name: 'precheck_cpc_suggest',
        arguments: {
          code:
            'A method of rate limiting TCP packets comprising the steps of token bucket refill and gossip reconciliation.',
        },
      },
    },
  ]);
  const res = byId(responses, 19);
  assert.ok(!res.result.isError);
  const text = res.result.content[0].text;
  assert.match(text, /H04L|G06F/);
  assert.doesNotMatch(text, /D05B|B29C/);
});

test('precheck_cpc_suggest returns offline CPC hints', async () => {
  const { responses } = await runMcp([
    INIT,
    {
      jsonrpc: '2.0',
      id: 9,
      method: 'tools/call',
      params: { name: 'precheck_cpc_suggest', arguments: { code: LONG_INPUT } },
    },
  ]);
  const res = byId(responses, 9);
  assert.ok(!res.result.isError);
  assert.match(res.result.content[0].text, /CPC classification suggestions/);
  assert.match(res.result.content[0].text, /G06F9\/50/);
});

test('precheck_search_corpus returns formatted matches', async () => {
  const stub = await startStub({ body: SAMPLE_CORPUS_RESULT, path: '/search-corpus' });
  try {
    const { responses } = await runMcp(
      [
        INIT,
        {
          jsonrpc: '2.0',
          id: 10,
          method: 'tools/call',
          params: { name: 'precheck_search_corpus', arguments: { code: LONG_INPUT, limit: 5, confirm_upload: true } },
        },
      ],
      { env: { PRECHECK_SEARCH_URL: stub.url } },
    );
    const res = byId(responses, 10);
    assert.ok(!res.result.isError);
    assert.match(res.result.content[0].text, /Corpus search/);
    assert.match(res.result.content[0].text, /US1234567/);
    assert.equal(stub.requests.length, 1);
  } finally {
    await stub.close();
  }
});

test('precheck_deliverables returns download URLs', async () => {
  const { responses } = await runMcp(
    [
      INIT,
      {
        jsonrpc: '2.0',
        id: 11,
        method: 'tools/call',
        params: {
          name: 'precheck_deliverables',
          arguments: { report_id: 'PPC-2026-06-15-ABCDE', session_key: 'test-key' },
        },
      },
    ],
    { env: { PRECHECK_API_URL: 'http://127.0.0.1:9/.netlify/functions/analyze' } },
  );
  const res = byId(responses, 11);
  assert.match(res.result.content[0].text, /filing_packet/);
  assert.match(res.result.content[0].text, /report_id=PPC-2026-06-15-ABCDE/);
  assert.doesNotMatch(res.result.content[0].text, /[?&]k=test-key/);
  assert.match(res.result.content[0].text, /x-session-key/);
});

test('precheck_lookup_patent returns formatted metadata', async () => {
  const stub = await startStub({
    path: '/lookup-patent',
    body: {
      query: 'US1234567B2',
      parsed: { display: 'US1234567B2' },
      odp_available: true,
      odp_found: true,
      odp: { title: 'Distributed throttling system', patent_number: '1234567' },
      uspto_public_url: 'https://patents.google.com/patent/US1234567B2',
    },
  });
  try {
    const { responses } = await runMcp(
      [
        INIT,
        {
          jsonrpc: '2.0',
          id: 12,
          method: 'tools/call',
          params: { name: 'precheck_lookup_patent', arguments: { patent_id: 'US1234567B2' } },
        },
      ],
      { env: { PRECHECK_LOOKUP_URL: stub.url } },
    );
    const res = byId(responses, 12);
    assert.ok(!res.result.isError);
    assert.match(res.result.content[0].text, /Patent lookup/);
    assert.match(res.result.content[0].text, /Distributed throttling/);
    assert.equal(stub.requests.length, 1);
  } finally {
    await stub.close();
  }
});

test('precheck_compare_to_patent returns similarity analysis', async () => {
  const stub = await startStub({
    path: '/compare-to-patent',
    body: {
      patent_query: 'US1234567B2',
      patent: { display_id: 'US1234567B2', title: 'Distributed throttling system' },
      relevance_pct: 71,
      prior_art_analysis: {
        prior_art_risk: 'medium',
        summary_sentence: 'Moderate corpus overlap.',
        closest_references: [{ title: 'Distributed throttling system', likely_statute: '§103' }],
      },
    },
  });
  try {
    const { responses } = await runMcp(
      [
        INIT,
        {
          jsonrpc: '2.0',
          id: 13,
          method: 'tools/call',
          params: {
            name: 'precheck_compare_to_patent',
            arguments: { code: LONG_INPUT, patent_id: 'US1234567B2', confirm_upload: true },
          },
        },
      ],
      { env: { PRECHECK_COMPARE_URL: stub.url } },
    );
    const res = byId(responses, 13);
    assert.ok(!res.result.isError);
    assert.match(res.result.content[0].text, /Compare to patent/);
    assert.match(res.result.content[0].text, /71%/);
    assert.equal(stub.requests.length, 1);
  } finally {
    await stub.close();
  }
});

test('a local MCP server can use the email and consent its user configured', async () => {
  const stub = await startStub({
    body: {
      ...SAMPLE_RESULT,
      saved_report: {
        report_id: 'PPC-2026-12-22-ABCDE',
        view_url: 'https://example.test/r/abc',
        emailed: false,
      },
    },
  });
  const call = (id, args) => ({
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: {
      name: 'precheck_legal_context',
      arguments: { code: LONG_INPUT, confirm_upload: true, ...args },
    },
  });
  try {
    const { responses } = await runMcp(
      [INIT, call(31, {}), call(32, { agree_to_emails: false }), call(33, { email: 'x@example.com' })],
      {
        env: {
          PRECHECK_API_URL: stub.url,
          PRECHECK_EMAIL: 'inventor@example.com',
          PRECHECK_AGREE_TO_EMAILS: 'yes',
        },
      },
    );
    const text = byId(responses, 31).result.content[0].text;
    assert.match(text, /Report PPC-2026-12-22-ABCDE saved: https:\/\/example\.test\/r\/abc/);
    assert.match(text, /not emailed this time/);
    assert.equal(byId(responses, 32).result.isError, true, 'an explicit no wins');
    assert.equal(byId(responses, 33).result.isError, true, 'saved consent covers one address');
    assert.equal(stub.requests.length, 1);
    assert.equal(stub.requests[0].body.email, 'inventor@example.com');
  } finally {
    await stub.close();
  }
});
