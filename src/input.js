// Resolve invention text from MCP tool arguments (inline code or local path).

import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

import { MIN_CODE_CHARS } from './api.js';
import { resolveAllowedFilePath } from './paths.js';

/**
 * @returns {Promise<{ ok: true, text: string, filename: string | undefined, bytes: number } | { ok: false, error: string }>}
 */
export async function resolveInventionInput({
  code,
  path: filePath,
  filename,
  allowDir,
  allow_dir,
} = {}) {
  let text = typeof code === 'string' ? code : '';
  let name = typeof filename === 'string' ? filename : undefined;
  let bytes = text ? Buffer.byteLength(text, 'utf8') : 0;

  if (!text && filePath) {
    const allowed = resolveAllowedFilePath(filePath, { allowDir: allowDir || allow_dir });
    if (!allowed.ok) return allowed;
    try {
      const info = await stat(allowed.path);
      bytes = info.size;
      text = await readFile(allowed.path, 'utf8');
    } catch (err) {
      return { ok: false, error: `Could not read file "${filePath}": ${err.message}` };
    }
    if (!name) name = path.basename(allowed.path);
  } else if (text) {
    bytes = Buffer.byteLength(text, 'utf8');
  }

  if (!text || text.trim().length < MIN_CODE_CHARS) {
    return {
      ok: false,
      error: `Provide at least ${MIN_CODE_CHARS} characters via "code" or a readable "path".`,
    };
  }

  return { ok: true, text, filename: name, bytes };
}
