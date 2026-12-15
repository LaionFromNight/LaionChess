// CI gate for course data: replays every published line through the app's own
// chess engine and fails on illegal SAN, illegal moves or duplicate ids.
// Developer-facing output (CI log), so messages stay in code, untranslated.
//
// Run: npm run validate:courses

import { join } from 'node:path';
import { validateCourses } from './courseValidation/index';
import type { CourseResult, Problem, ValidationReport } from './courseValidation/types';

const coursesDir = join(process.cwd(), 'public', 'courses');
const report: ValidationReport = validateCourses(coursesDir);

function formatProblem(p: Problem): string {
  const where = [p.file, p.lineId ? `line "${p.lineId}"` : null, p.ply ? `half-move ${p.ply}` : null]
    .filter(Boolean)
    .join(' · ');
  return `  ${where}: ${p.message}`;
}

function printCourse(r: CourseResult): void {
  const stats = `${r.status === 'PASS' ? 'ok' : 'broken'} · ${r.lines} lines · ${r.plies} plies replayed`;
  console.log(`${r.status === 'PASS' ? 'PASS' : 'FAIL'}  ${r.entry.file}  (${stats})`);
  for (const p of r.problems) console.log(formatProblem(p));
}

let failed = false;

console.log(`Course data validation — ${report.results.length} courses in manifest.json`);
console.log('');

for (const p of report.manifestProblems) {
  console.log(formatProblem(p));
  failed = true;
}
for (const r of report.results) {
  printCourse(r);
  if (r.status === 'FAIL') failed = true;
}

const warnings = [...report.manifestWarnings, ...report.results.flatMap(r => r.warnings)];
for (const w of warnings) console.log(`WARN  ${formatProblem(w)}`);

const errorCount =
  report.manifestProblems.length +
  report.results.reduce((n, r) => n + r.problems.length, 0);
const passed = report.results.filter(r => r.status === 'PASS').length;

console.log('');
console.log(
  `Summary: ${passed}/${report.results.length} courses passed · ${errorCount} error(s) · ${warnings.length} warning(s)`
);

if (failed) {
  console.log('Course data validation FAILED');
  process.exit(1);
}
console.log('Course data validation PASSED');