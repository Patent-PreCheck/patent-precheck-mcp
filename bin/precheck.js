#!/usr/bin/env node
// Patent PreCheck CLI.
//
//   precheck score <file|->   Score a file (or stdin) for prior-art density / risk
//   precheck pillars          Print the scoring reference (pillars + bands)
//   precheck review           Print the Interactive Code Review signup URL
//   precheck mcp              Run as an MCP server over stdio (for AI agents)
//
// stdout carries data; progress/errors go to stderr; exit codes are typed so
// the command composes in scripts and CI.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { callAnalyze, reviewSignupUrl } from '../src/api.js';
import { EMAIL_CONSENT_TEXT, confirmCliEmail, confirmCliUpload } from '../src/consent.js';
import { formatByteSize, resolveAllowedFilePath } from '../src/paths.js';
import { renderScoreText, renderPillarsReference } from '../src/render.js';

const EXIT_OK = 0;
const EXIT_USAGE = 1;
const EXIT_REQUEST = 2;
const EXIT_GATE = 3;
const EXIT_BELOW_MIN = 4;
const MIN_SCORE_RE = /^(100(\.0+)?|\d{1,2}(\.\d+)?)$/;

function version() {
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    return JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8')).version;
  } catch {
    return '0.0.0';
  }
}

function usage() {
  process.stderr.write(
    `precheck \u2014 Patent PreCheck CLI + MCP server (v${version()})\n\n` +
      'Usage:\n' +
      '  precheck score <file|->  [--filename name.ext] [--tier free] [--format text|json]\n' +
      '                           [--min-score N] [--allow-dir DIR] [--yes]\n' +
      '                           [--email you@example.com --agree-to-emails]\n' +
      '  precheck pillars\n' +
      '  precheck review\n' +
      '  precheck mcp\n\n' +
      'File reads require --allow-dir or PRECHECK_ALLOW_DIR.\n' +
      'Uploads require confirmation (--yes for scripts).\n\n' +
      'A free score also requires your email. --agree-to-emails means:\n' +
      `  "${EMAIL_CONSENT_TEXT}"\n` +
      'Scripts can set PRECHECK_EMAIL and PRECHECK_AGREE_TO_EMAILS=yes instead.\n',
  );
}

function parseScoreArgs(argv) {
  const opts = {
    input: null,
    filename: null,
    tier: undefined,
    format: 'text',
    minScore: null,
    allowDir: null,
    yes: false,
    email: undefined,
    agreeToEmails: undefined,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--filename') opts.filename = argv[++i];
    else if (a === '--tier') opts.tier = argv[++i];
    else if (a === '--format') opts.format = argv[++i];
    else if (a === '--min-score') opts.minScore = argv[++i] ?? '';
    else if (a === '--allow-dir') opts.allowDir = argv[++i];
    else if (a === '--email') opts.email = argv[++i];
    else if (a === '--agree-to-emails') opts.agreeToEmails = true;
    else if (a === '--yes' || a === '-y') opts.yes = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else if (!a.startsWith('-') || a === '-') opts.input = a;
  }
  return opts;
}

function readStdin() {
  return fs.readFileSync(0, 'utf8');
}

async function cmdScore(argv) {
  const opts = parseScoreArgs(argv);
  if (opts.help || !opts.input) {
    usage();
    process.exit(opts.help ? EXIT_OK : EXIT_USAGE);
  }
  if (opts.minScore !== null && !MIN_SCORE_RE.test(opts.minScore)) {
    process.stderr.write(
      `The minimum score must be a number from 0 to 100, not "${opts.minScore}".\n`,
    );
    process.exit(EXIT_USAGE);
  }

  let code;
  let filename = opts.filename;
  let bytes = 0;
  if (opts.input === '-') {
    code = readStdin();
    bytes = Buffer.byteLength(code, 'utf8');
    if (!filename) filename = 'stdin.txt';
  } else {
    const allowed = resolveAllowedFilePath(opts.input, { allowDir: opts.allowDir });
    if (!allowed.ok) {
      process.stderr.write(`${allowed.error}\n`);
      process.exit(EXIT_USAGE);
    }
    if (!fs.existsSync(allowed.path)) {
      process.stderr.write(`File not found: ${allowed.path}\n`);
      process.exit(EXIT_USAGE);
    }
    const info = fs.statSync(allowed.path);
    if (!info.isFile()) {
      process.stderr.write(`Not a file: ${allowed.path}\n`);
      process.exit(EXIT_USAGE);
    }
    bytes = info.size;
    code = fs.readFileSync(allowed.path, 'utf8');
    if (!filename) filename = path.basename(allowed.path);
  }

  const confirmed = await confirmCliUpload({ filename, bytes, yes: opts.yes });
  if (!confirmed) {
    process.stderr.write('Aborted — nothing uploaded.\n');
    process.exit(EXIT_USAGE);
  }

  const email = await confirmCliEmail({ email: opts.email, agree: opts.agreeToEmails });
  if (!email) process.exit(EXIT_REQUEST);

  process.stderr.write(`Analyzing ${filename} (${formatByteSize(bytes)}) with Patent PreCheck\u2026\n`);
  const { ok, data, error } = await callAnalyze({
    code,
    filename,
    tier: opts.tier,
    email,
    agreeToEmails: true,
  });
  if (!ok) {
    process.stderr.write(`${error}\n`);
    process.exit(EXIT_REQUEST);
  }

  if (opts.format === 'json') {
    process.stdout.write(JSON.stringify(data, null, 2) + '\n');
  } else {
    process.stdout.write(renderScoreText(data, { filename }) + '\n');
  }

  if (data.gate_passed === false) process.exit(EXIT_GATE);

  const score = data.patentability_score ?? data.overall_score;
  if (typeof score !== 'number' || score < 0 || score > 100) {
    process.stderr.write('The response had no usable patentability score.\n');
    process.exit(EXIT_REQUEST);
  }
  if (opts.minScore !== null && score < Number(opts.minScore)) {
    process.stderr.write(`Score ${score} is below --min-score ${opts.minScore}\n`);
    process.exit(EXIT_BELOW_MIN);
  }
  process.exit(EXIT_OK);
}

async function main() {
  const [, , cmd, ...rest] = process.argv;
  switch (cmd) {
    case 'score':
      await cmdScore(rest);
      break;
    case 'pillars':
      process.stdout.write(renderPillarsReference() + '\n');
      break;
    case 'review':
      process.stdout.write(reviewSignupUrl() + '\n');
      break;
    case 'mcp': {
      const { runStdio } = await import('../src/server.js');
      await runStdio();
      break;
    }
    case '--version':
    case '-V':
      process.stdout.write(version() + '\n');
      break;
    case '--help':
    case '-h':
    case undefined:
      usage();
      process.exit(cmd === undefined ? EXIT_USAGE : EXIT_OK);
      break;
    default:
      process.stderr.write(`Unknown command: ${cmd}\n`);
      usage();
      process.exit(EXIT_USAGE);
  }
}

main().catch((err) => {
  process.stderr.write(`Error: ${err.message}\n`);
  process.exit(EXIT_REQUEST);
});
