import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

import { startStub, runCli, SAMPLE_RESULT } from './helpers.js';

const LONG_INPUT =
  'A novel distributed rate limiter using a probabilistic sketch to bound memory ' +
  'while reconciling per-key counts via gossip every 50ms across a cluster.';
const CONSENT = ['--email', 'inventor@example.com', '--agree-to-emails'];

test('score (text) prints a report and exits 0', async () => {
  const stub = await startStub();
  try {
    const { code, stdout } = await runCli(['score', '-', '--yes', ...CONSENT], {
      env: { PRECHECK_API_URL: stub.url, PRECHECK_SITE_URL: 'https://example.test' },
      input: LONG_INPUT,
    });
    assert.equal(code, 0);
    assert.match(stdout, /prior-art density \/ risk profile 72\/100/);
    assert.match(stdout, /Promising/);
    // The request actually reached our stub with the input body.
    assert.equal(stub.requests.length, 1);
    assert.equal(stub.requests[0].body.code, LONG_INPUT);
    assert.equal(stub.requests[0].body.email, 'inventor@example.com');
    assert.equal(stub.requests[0].body.agree_to_emails, true);
  } finally {
    await stub.close();
  }
});

test('score --format json emits raw JSON on stdout', async () => {
  const stub = await startStub();
  try {
    const { code, stdout } = await runCli(['score', '-', '--yes', ...CONSENT, '--format', 'json'], {
      env: { PRECHECK_API_URL: stub.url },
      input: LONG_INPUT,
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(stdout);
    assert.equal(parsed.patentability_score, 72);
  } finally {
    await stub.close();
  }
});

test('score --min-score above the result exits 4 (CI gate)', async () => {
  const stub = await startStub();
  try {
    const { code, stderr } = await runCli(['score', '-', '--yes', ...CONSENT, '--min-score', '80'], {
      env: { PRECHECK_API_URL: stub.url },
      input: LONG_INPUT,
    });
    assert.equal(code, 4);
    assert.match(stderr, /below --min-score 80/);
  } finally {
    await stub.close();
  }
});

test('score --min-score below the result exits 0', async () => {
  const stub = await startStub();
  try {
    const { code } = await runCli(['score', '-', '--yes', ...CONSENT, '--min-score', '60'], {
      env: { PRECHECK_API_URL: stub.url },
      input: LONG_INPUT,
    });
    assert.equal(code, 0);
  } finally {
    await stub.close();
  }
});

test('score exits 2 when the response has no usable score, with or without --min-score', async () => {
  for (const patentability_score of [undefined, null, 'high', '99', 900, -1]) {
    const stub = await startStub({ body: { gate_passed: true, patentability_score } });
    try {
      for (const min of [[], ['--min-score', '60']]) {
        const { code, stderr } = await runCli(['score', '-', '--yes', ...CONSENT, ...min], {
          env: { PRECHECK_API_URL: stub.url },
          input: LONG_INPUT,
        });
        assert.equal(code, 2, `${JSON.stringify(patentability_score)} ${min}`);
        assert.match(stderr, /no usable patentability score/);
      }
    } finally {
      await stub.close();
    }
  }
});

test('score rejects an invalid --min-score before uploading anything', async () => {
  const stub = await startStub();
  try {
    for (const min of [['99%'], ['high'], ['-5'], ['101'], ['0x10'], [''], []]) {
      const { code, stderr } = await runCli(
        ['score', '-', '--yes', ...CONSENT, '--min-score', ...min],
        { env: { PRECHECK_API_URL: stub.url }, input: LONG_INPUT },
      );
      assert.equal(code, 1, JSON.stringify(min));
      assert.match(stderr, /minimum score must be a number from 0 to 100/);
    }
    assert.equal(stub.requests.length, 0);
    for (const min of ['0', '60.5', '72']) {
      const args = ['score', '-', '--yes', ...CONSENT, '--min-score', min];
      const { code } = await runCli(args, {
        env: { PRECHECK_API_URL: stub.url },
        input: LONG_INPUT,
      });
      assert.equal(code, 0, min);
    }
  } finally {
    await stub.close();
  }
});

test('score on §101-gate-failed subject matter exits 3', async () => {
  const stub = await startStub({
    body: { gate_passed: false, gate_reason: 'abstract idea' },
  });
  try {
    const { code, stdout } = await runCli(['score', '-', '--yes', ...CONSENT], {
      env: { PRECHECK_API_URL: stub.url },
      input: LONG_INPUT,
    });
    assert.equal(code, 3);
    assert.match(stdout, /NOT eligible/);
  } finally {
    await stub.close();
  }
});

test('score surfaces an HTTP error from the API and exits 2', async () => {
  const stub = await startStub({ status: 500, body: { error: 'engine down' } });
  try {
    const { code, stderr } = await runCli(['score', '-', '--yes', ...CONSENT], {
      env: { PRECHECK_API_URL: stub.url },
      input: LONG_INPUT,
    });
    assert.equal(code, 2);
    assert.match(stderr, /engine down/);
  } finally {
    await stub.close();
  }
});

test('score with a missing file exits 1', async () => {
  const { code, stderr } = await runCli(['score', '/no/such/file.ts', '--allow-dir', '/tmp', '--yes'], {
    env: { PRECHECK_API_URL: 'http://127.0.0.1:1/analyze' },
  });
  assert.equal(code, 1);
  assert.match(stderr, /File not found|outside the allow-listed/);
});

test('score --allow-dir . keeps the file path (does not EISDIR on ".")', async () => {
  const stub = await startStub();
  const fs = await import('node:fs/promises');
  const os = await import('node:os');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ppc-allow-dir-'));
  const file = path.join(dir, 'widget.ts');
  await fs.writeFile(file, LONG_INPUT, 'utf8');
  try {
    const { code, stdout, stderr } = await runCli(
      ['score', file, '--allow-dir', dir, '--yes', ...CONSENT, '--format', 'json'],
      { env: { PRECHECK_API_URL: stub.url }, cwd: dir },
    );
    assert.equal(code, 0, stderr);
    assert.doesNotMatch(stderr, /EISDIR/);
    const parsed = JSON.parse(stdout);
    assert.equal(parsed.patentability_score, 72);
    assert.equal(stub.requests.length, 1);
    assert.equal(stub.requests[0].body.filename, 'widget.ts');
  } finally {
    await stub.close();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('score with --allow-dir . as the only path arg exits 1 (directory, not input overwrite)', async () => {
  const { code, stderr } = await runCli(['score', '.', '--allow-dir', '.', '--yes'], {
    env: { PRECHECK_API_URL: 'http://127.0.0.1:1/analyze' },
  });
  assert.equal(code, 1);
  assert.match(stderr, /Not a file|outside the allow-listed|File not found/);
  assert.doesNotMatch(stderr, /EISDIR/);
});

test('score without --yes on a piped file refuses the upload', async () => {
  const { code, stderr } = await runCli(['score', '-'], {
    env: { PRECHECK_API_URL: 'http://127.0.0.1:1/analyze' },
    input: LONG_INPUT,
  });
  assert.equal(code, 1);
  assert.match(stderr, /--yes|confirmation/i);
});

test('score with no input prints usage and exits 1', async () => {
  const { code, stderr } = await runCli(['score']);
  assert.equal(code, 1);
  assert.match(stderr, /Usage:/);
});

test('pillars works offline and exits 0', async () => {
  const { code, stdout } = await runCli(['pillars']);
  assert.equal(code, 0);
  assert.match(stdout, /Pillars:/);
  assert.match(stdout, /Eligibility/);
});

test('review prints the signup URL and exits 0', async () => {
  const { code, stdout } = await runCli(['review'], {
    env: { PRECHECK_SITE_URL: 'https://example.test' },
  });
  assert.equal(code, 0);
  assert.match(stdout, /example\.test\/review-signup/);
  assert.match(stdout, /utm_source=patent-precheck-mcp/);
});

test('--version prints a version and exits 0', async () => {
  const { code, stdout } = await runCli(['--version']);
  assert.equal(code, 0);
  assert.match(stdout.trim(), /^\d+\.\d+\.\d+/);
});

test('unknown command prints usage and exits 1', async () => {
  const { code, stderr } = await runCli(['frobnicate']);
  assert.equal(code, 1);
  assert.match(stderr, /Unknown command/);
});

test('score never treats --yes, a partial option or half a setting as email consent', async () => {
  const stub = await startStub();
  const cases = [
    { args: [] },
    { args: ['--email', 'inventor@example.com'] },
    { args: ['--agree-to-emails'] },
    { args: ['--email', 'not-an-email', '--agree-to-emails'] },
    { args: [], env: { PRECHECK_EMAIL: 'inventor@example.com' } },
    { args: [], env: { PRECHECK_AGREE_TO_EMAILS: 'yes' } },
    {
      args: ['--email', 'someone-else@example.com'],
      env: { PRECHECK_EMAIL: 'inventor@example.com', PRECHECK_AGREE_TO_EMAILS: 'yes' },
    },
  ];
  try {
    for (const { args, env } of cases) {
      const { code, stderr } = await runCli(['score', '-', '--yes', ...args], {
        env: { PRECHECK_API_URL: stub.url, ...env },
        input: LONG_INPUT,
      });
      assert.equal(code, 2, JSON.stringify({ args, env }));
      assert.match(stderr, /I agree to receive my free score by email/);
      assert.match(stderr.trim().split('\n').at(-1), /requires your email/);
    }
    assert.equal(stub.requests.length, 0);
  } finally {
    await stub.close();
  }
});

test('score accepts the email and consent from the environment', async () => {
  const stub = await startStub();
  try {
    const { code } = await runCli(['score', '-', '--yes'], {
      env: {
        PRECHECK_API_URL: stub.url,
        PRECHECK_EMAIL: 'inventor@example.com',
        PRECHECK_AGREE_TO_EMAILS: 'yes',
      },
      input: LONG_INPUT,
    });
    assert.equal(code, 0);
    assert.equal(stub.requests[0].body.email, 'inventor@example.com');
  } finally {
    await stub.close();
  }
});
