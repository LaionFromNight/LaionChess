// Runs every check in this folder: `*-test.ts` and `validate-*.ts`, in parallel.
// A new file with one of these names is picked up on its own, here and in CI.
// Developer-facing output (CI log), so messages stay in code, untranslated.
//
// Run: npm test            all checks; prints the output of the failed ones
//      npm test -- route   only the checks whose name contains "route"

import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const tsx = createRequire(import.meta.url).resolve('tsx/cli');
const filter = process.argv[2] ?? '';

const files = readdirSync(dir)
  .filter(f => (f.endsWith('-test.ts') || (f.startsWith('validate-') && f.endsWith('.ts'))) && f.includes(filter))
  .sort();

function run(file) {
  return new Promise(resolve => {
    let output = '';
    const child = spawn(process.execPath, [tsx, `scripts/${file}`], { cwd: dirname(dir) });
    child.stdout.on('data', d => { output += d; });
    child.stderr.on('data', d => { output += d; });
    child.on('error', e => resolve({ file, ok: false, output: String(e) }));
    child.on('close', code => resolve({ file, ok: code === 0, output }));
  });
}

const results = await Promise.all(files.map(run));
for (const r of results) {
  if (!r.ok) console.log(`──── ${r.file} ────\n${r.output}`);
}
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.file}`);

const failed = results.filter(r => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
// Finding no file at all means the runner is broken, not that everything is fine.
process.exit(failed > 0 || results.length === 0 ? 1 : 0);
