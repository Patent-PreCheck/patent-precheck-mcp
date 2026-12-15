import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

test('server.json description stays within MCP Registry 100-char limit', () => {
  const server = readJson('server.json');
  assert.ok(typeof server.description === 'string');
  assert.ok(
    server.description.length <= 100,
    `description is ${server.description.length} chars (max 100): ${server.description}`,
  );
});

test('server.json package version matches package.json and remotes stay hosted', () => {
  const pkg = readJson('package.json');
  const server = readJson('server.json');
  assert.equal(server.version, pkg.version);
  assert.equal(pkg.mcpName, server.name);
  assert.equal(server.packages?.[0]?.version, pkg.version);
  assert.equal(server.packages?.[0]?.identifier, '@patentprecheck/mcp');
  assert.deepEqual(server.remotes, [
    { type: 'streamable-http', url: 'https://patentprecheck.com/mcp' },
  ]);
});

test('Cursor Directory auto-detect file (.mcp.json) points at hosted cold install', () => {
  const mcp = readJson('.mcp.json');
  const entry = mcp.mcpServers?.['patent-precheck'];
  assert.ok(entry, 'expected mcpServers.patent-precheck');
  assert.equal(entry.url, 'https://patentprecheck.com/mcp');
  assert.equal(entry.command, undefined, 'cold path must not require npx/command');
});

test('Cursor plugin manifest names the public mirror', () => {
  const plugin = readJson('.cursor-plugin/plugin.json');
  assert.equal(plugin.name, 'patent-precheck');
  assert.match(String(plugin.repository || ''), /patent-precheck-mcp/);
  assert.match(String(plugin.homepage || ''), /patentprecheck\.com\/integrations/);
});

test('Add to Cursor badges prefer hosted cold config (no Node)', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const hostedB64 = Buffer.from(
    JSON.stringify({ url: 'https://patentprecheck.com/mcp' }),
    'utf8',
  ).toString('base64');
  assert.match(
    readme,
    new RegExp(`cursor\\.com/install-mcp\\?name=patent-precheck&config=${hostedB64}`),
  );
});
