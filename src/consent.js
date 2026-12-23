// First-run / per-upload consent: show filename + size and require an explicit yes.

import readline from 'node:readline/promises';
import { stdin as input, stdout as output, stderr } from 'node:process';

import { formatByteSize } from './paths.js';

export function consentPrompt({ filename, bytes }) {
  const name = filename || 'invention.txt';
  const size = formatByteSize(bytes);
  return `Upload "${name}" (${size}) to Patent PreCheck? This sends the file to patentprecheck.com for scoring. [y/N] `;
}

export function describeUpload({ filename, bytes }) {
  return {
    filename: filename || 'invention.txt',
    bytes: Number.isFinite(Number(bytes)) ? Number(bytes) : 0,
    size_label: formatByteSize(bytes),
  };
}

export function consentDeniedMessage({ filename, bytes }) {
  const info = describeUpload({ filename, bytes });
  return (
    `Upload not sent. Ask the user to confirm this file first:\n` +
    `  File: ${info.filename}\n` +
    `  Size: ${info.size_label}\n` +
    `If they agree, call again with confirm_upload: true.`
  );
}

export function isUploadConfirmed(value) {
  if (value === true || value === 'true') return true;
  if (typeof value === 'string' && /^(y|yes)$/i.test(value.trim())) return true;
  return false;
}

/**
 * CLI gate. `--yes` skips the prompt (scripts / CI). Non-TTY requires `--yes`.
 * @returns {Promise<boolean>}
 */
export async function confirmCliUpload({ filename, bytes, yes = false } = {}) {
  const prompt = consentPrompt({ filename, bytes });
  if (yes) {
    stderr.write(`Uploading ${filename || 'invention.txt'} (${formatByteSize(bytes)}) to Patent PreCheck.\n`);
    return true;
  }
  if (!input.isTTY || !output.isTTY) {
    stderr.write(
      `Refusing to upload without confirmation. Re-run with --yes after reviewing:\n` +
        `  ${filename || 'invention.txt'} (${formatByteSize(bytes)})\n`,
    );
    return false;
  }
  const rl = readline.createInterface({ input, output: stderr });
  try {
    const answer = await rl.question(prompt);
    return isUploadConfirmed(answer);
  } finally {
    rl.close();
  }
}

// A free score needs the user's email and consent, in the website's own words
// (apps/website/analyze.html). Upload confirmation never counts as this consent.

export const EMAIL_CONSENT_TEXT =
  'I agree to receive my free score by email and occasional updates about the Patent PreCheck platform.';
export const EMAIL_CONSENT_DETAIL =
  'Your information will never be shared or sold to anyone, at any time, for any reason, except as required by law.';
const EMAIL_CONSENT_LINKS =
  'We never send your disclosure. Unsubscribe anytime. ' +
  'Privacy: https://patentprecheck.com/privacy  Terms: https://patentprecheck.com/terms';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function emailSettings() {
  const { env } = process;
  return {
    email: (env.PRECHECK_EMAIL || env.PPC_EMAIL || '').trim(),
    agreed: /^(yes|true)$/i.test(
      (env.PRECHECK_AGREE_TO_EMAILS || env.PPC_AGREE_TO_EMAILS || '').trim(),
    ),
  };
}

/**
 * The email to score for, with the user's consent to it. Values passed in the
 * call win over the user's own environment settings, and consent saved there
 * covers only the address saved with it.
 * @returns {{ ok: boolean, email: string }}
 */
export function resolveEmailConsent({ email, agree, useEnv = true } = {}) {
  const saved = useEnv ? emailSettings() : { email: '', agreed: false };
  const given = typeof email === 'string' ? email.trim() : '';
  const address = given || saved.email;
  const savedConsent =
    agree === undefined && saved.agreed && address.toLowerCase() === saved.email.toLowerCase();
  const ok = (agree === true || savedConsent) && EMAIL_RE.test(address);
  return { ok, email: address };
}

function emailConsentWording() {
  return `  "${EMAIL_CONSENT_TEXT}"\n  ${EMAIL_CONSENT_DETAIL}\n  ${EMAIL_CONSENT_LINKS}`;
}

/** What an AI agent must ask its user before a free score. */
export function emailConsentNeededMessage() {
  return (
    'Nothing was sent. A free score requires the user\u2019s email and consent. ' +
    'Ask the user for their email address, show them this wording, and ask if they agree:\n' +
    `${emailConsentWording()}\n` +
    'Only after the user says yes, call again with their email and agree_to_emails: true. ' +
    'Never guess the address or agree for them.'
  );
}

/**
 * CLI gate. Uses --email / --agree-to-emails or the environment settings, and
 * otherwise asks when there is a terminal. `--yes` does not answer this.
 * @returns {Promise<string>} the email, or '' when consent was not given
 */
export async function confirmCliEmail({ email, agree } = {}) {
  const given = resolveEmailConsent({ email, agree });
  if (given.ok) return given.email;
  if (input.isTTY && output.isTTY && agree !== true) {
    const rl = readline.createInterface({ input, output: stderr });
    try {
      const address = given.email || (await rl.question('Email for your free score: ')).trim();
      stderr.write(`${emailConsentWording()}\n`);
      const answer = await rl.question(`Do you agree, using ${address}? [y/N] `);
      const agreed = /^(y|yes)$/i.test(answer.trim());
      const asked = resolveEmailConsent({ email: address, agree: agreed });
      if (asked.ok) return asked.email;
    } finally {
      rl.close();
    }
  } else {
    stderr.write(`${emailConsentWording()}\n`);
  }
  stderr.write(
    'Nothing was sent. A free score requires your email and your agreement to the wording above: ' +
      'add --email you@example.com --agree-to-emails\n',
  );
  return '';
}
