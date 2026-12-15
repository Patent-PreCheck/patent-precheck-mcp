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
