import { test } from 'node:test';
import assert from 'node:assert/strict';

import { HTTP_TOOL_SCHEMAS } from '../src/tool_handlers.js';
import { startStub, runMcp } from './helpers.js';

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

const UPLOAD_TOOLS = [
  'precheck_score',
  'precheck_prior_art',
  'precheck_rejection_patterns',
  'precheck_legal_context',
  'precheck_search_corpus',
  'precheck_compare_to_patent',
];

test('HTTP schemas require described confirm_upload on every resolveWithConsent tool', () => {
  for (const name of UPLOAD_TOOLS) {
    const tool = HTTP_TOOL_SCHEMAS.find((item) => item.name === name);
    assert.ok(tool, name);
    assert.equal(tool.inputSchema.additionalProperties, false, name);
    const field = tool.inputSchema.properties.confirm_upload;
    assert.ok(field, `${name} must advertise confirm_upload`);
    assert.equal(field.type, 'boolean');
    assert.match(String(field.description || ''), /confirm/i);
    assert.ok(
      tool.inputSchema.required.includes('confirm_upload'),
      `${name} must require confirm_upload so a schema-faithful agent can pass consent`,
    );
  }
});

test('stdio listed schemas include confirm_upload on every resolveWithConsent tool', async () => {
  const { responses } = await runMcp([INIT, { jsonrpc: '2.0', id: 2, method: 'tools/list' }]);
  const list = responses.find((row) => row.id === 2);
  const tools = list.result.tools;
  for (const name of UPLOAD_TOOLS) {
    const tool = tools.find((item) => item.name === name);
    assert.ok(tool, name);
    const schema = tool.inputSchema || {};
    const properties = schema.properties || {};
    assert.ok(properties.confirm_upload, `${name} stdio schema must include confirm_upload`);
  }
});

test('scoring tools advertise the email and consent fields', async () => {
  const { responses } = await runMcp([INIT, { jsonrpc: '2.0', id: 2, method: 'tools/list' }]);
  const stdioTools = responses.find((row) => row.id === 2).result.tools;
  for (const name of UPLOAD_TOOLS.slice(0, 4)) {
    const hosted = HTTP_TOOL_SCHEMAS.find((item) => item.name === name).inputSchema;
    assert.ok(hosted.required.includes('email'), name);
    assert.ok(hosted.required.includes('agree_to_emails'), name);
    const stdio = stdioTools.find((item) => item.name === name).inputSchema;
    for (const schema of [hosted, stdio]) {
      assert.match(schema.properties.agree_to_emails.description, /I agree to receive my free score/);
      assert.equal(schema.properties.agree_to_emails.default, undefined);
      assert.ok(schema.properties.invention_kind, `${name} invention_kind`);
    }
  }
});

test('schema-faithful confirm_upload:true reaches the hosted analyze path', async () => {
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
            name: 'precheck_legal_context',
            arguments: {
              code: 'A novel distributed rate limiter using a probabilistic sketch.',
              confirm_upload: true,
              email: 'inventor@example.com',
              agree_to_emails: true,
            },
          },
        },
      ],
      { env: { PRECHECK_API_URL: stub.url } },
    );
    const res = responses.find((row) => row.id === 3);
    assert.ok(res.result);
    assert.ok(!res.result.isError);
    assert.equal(stub.requests.length, 1);
  } finally {
    await stub.close();
  }
});
