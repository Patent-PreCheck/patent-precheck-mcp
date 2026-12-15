// Local file reads must stay inside a user-named allow-list directory.

import fs from 'node:fs';
import path from 'node:path';

function collectAllowDirs({ allowDir, allowDirs } = {}) {
  const dirs = [];
  if (typeof allowDir === 'string' && allowDir.trim()) dirs.push(allowDir.trim());
  if (Array.isArray(allowDirs)) {
    for (const d of allowDirs) {
      if (typeof d === 'string' && d.trim()) dirs.push(d.trim());
    }
  }
  const env = process.env.PRECHECK_ALLOW_DIR || process.env.PPC_ALLOW_DIR || '';
  if (env.trim()) {
    for (const part of env.split(path.delimiter)) {
      if (part.trim()) dirs.push(part.trim());
    }
  }
  return dirs;
}

function realExisting(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

/**
 * @returns {{ ok: true, path: string } | { ok: false, error: string }}
 */
export function resolveAllowedFilePath(filePath, opts = {}) {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    return { ok: false, error: 'A file path is required.' };
  }
  const dirs = collectAllowDirs(opts);
  if (!dirs.length) {
    return {
      ok: false,
      error:
        'File reads require an allow-listed directory. Pass --allow-dir, allow_dir, or set PRECHECK_ALLOW_DIR.',
    };
  }
  const resolved = realExisting(path.resolve(filePath));
  for (const dir of dirs) {
    const root = realExisting(path.resolve(dir));
    if (resolved === root || resolved.startsWith(root + path.sep)) {
      return { ok: true, path: resolved };
    }
  }
  return {
    ok: false,
    error: 'Path is outside the allow-listed directory. Name the directory that contains this file.',
  };
}

export function formatByteSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return 'unknown size';
  if (n < 1024) return `${n} bytes`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}
