// The engine is a CommonJS file, but this package is `"type": "module"`, so Node
// refuses to run it in place. It runs from a temporary copy outside the package.

import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function copyEngine(engineDir: string): { path: string; remove: () => void } {
  const dir = mkdtempSync(join(tmpdir(), 'laionchess-engine-'));
  cpSync(engineDir, dir, { recursive: true });
  return { path: join(dir, 'stockfish.js'), remove: () => rmSync(dir, { recursive: true, force: true }) };
}
