import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { stripSecrets } from '../src/secrets.js';
import { resolveAllowedFilePath } from '../src/paths.js';
import { isAllowedServiceUrl, resolveServiceUrl } from '../src/hosts.js';
import { consentDeniedMessage, isUploadConfirmed } from '../src/consent.js';
import { suggestCpcCodes } from '../src/cpc_suggest.js';
import { DEFAULT_API } from '../src/hosts.js';

test('stripSecrets redacts common key patterns without echoing values', () => {
  const antExample = ['sk', 'ant', 'EXAMPLE00000000000000000000'].join('-');
  const githubPatExample = ['github', 'pat', 'EXAMPLE0000000000000000'].join('_');
  const sample = `const k = "${antExample}"; token=${githubPatExample} leftover`;
  const { text, redacted } = stripSecrets(sample);
  assert.ok(redacted >= 2);
  assert.doesNotMatch(text, new RegExp(['sk', 'ant', 'EXAMPLE'].join('-')));
  assert.doesNotMatch(text, new RegExp(['github', 'pat', 'EXAMPLE'].join('_')));
  assert.match(text, /REDACTED_ANTHROPIC_KEY/);
  assert.match(text, /REDACTED_GITHUB_PAT/);
});

test('resolveAllowedFilePath refuses paths outside the named directory', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppc-allow-'));
  const inside = path.join(dir, 'ok.txt');
  fs.writeFileSync(inside, 'hello world from invention text');
  const ok = resolveAllowedFilePath(inside, { allowDir: dir });
  assert.equal(ok.ok, true);
  const denied = resolveAllowedFilePath('/etc/passwd', { allowDir: dir });
  assert.equal(denied.ok, false);
  assert.match(denied.error, /outside the allow-listed/);
  const missingDir = resolveAllowedFilePath(inside, {});
  assert.equal(missingDir.ok, false);
  assert.match(missingDir.error, /allow-listed directory/);
});

test('host allowlist rejects arbitrary overrides', () => {
  assert.equal(isAllowedServiceUrl('https://evil.example/analyze'), false);
  assert.equal(resolveServiceUrl('https://evil.example/analyze', DEFAULT_API), DEFAULT_API);
  assert.equal(isAllowedServiceUrl('https://patentprecheck.com/.netlify/functions/analyze'), true);
  assert.equal(isAllowedServiceUrl('http://127.0.0.1:9/analyze'), true);
});

test('consent requires an explicit yes', () => {
  assert.equal(isUploadConfirmed(true), true);
  assert.equal(isUploadConfirmed('yes'), true);
  assert.equal(isUploadConfirmed(false), false);
  assert.match(consentDeniedMessage({ filename: 'widget.ts', bytes: 2048 }), /widget\.ts/);
  assert.match(consentDeniedMessage({ filename: 'widget.ts', bytes: 2048 }), /2\.0 KB/);
});

test('CPC confidence is not high on a single keyword', () => {
  const modelOnly = suggestCpcCodes('A system that uses a model.', { limit: 5 });
  assert.ok(modelOnly.suggestions.length);
  assert.ok(modelOnly.suggestions.every((s) => s.confidence !== 'high'));
  const cacheOnly = suggestCpcCodes('An improved cache.', { limit: 5 });
  assert.ok(cacheOnly.suggestions.every((s) => s.confidence !== 'high'));
});
