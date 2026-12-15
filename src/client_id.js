// Persistent client fingerprint for scoring rate limits (survives IP rotation).
// Stored next to the user's home config; never a secret.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const FILE_NAME = 'client-id';

export function clientIdPath() {
  const override = process.env.PRECHECK_CLIENT_ID_PATH;
  if (override) return override;
  return path.join(os.homedir(), '.patent-precheck', FILE_NAME);
}

export function loadOrCreateClientId() {
  const file = clientIdPath();
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (/^[A-Za-z0-9._-]{16,80}$/.test(existing)) return existing;
  } catch {
    /* create below */
  }
  const id = crypto.randomBytes(16).toString('hex');
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, `${id}\n`, { encoding: 'utf8', mode: 0o600 });
  } catch {
    /* still send the in-memory id this run */
  }
  return id;
}
