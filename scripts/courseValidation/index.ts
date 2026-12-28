// Wires the parts: manifest → per-course structure → engine replay and notes of
// every line. Produces the whole ValidationReport; printing and the exit code are
// the entry script's job.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkManifest } from './manifest';
import { checkCourse } from './course';
import { checkNotes } from './notes';
import { replayLine } from './replay';
import type { CourseResult, Problem, ValidationReport } from './types';

export function validateCourses(coursesDir: string): ValidationReport {
  const manifest = checkManifest(coursesDir);
  const results: CourseResult[] = [];

  for (const entry of manifest.entries) {
    const file = entry.file;
    const problems: Problem[] = [];
    const warnings: Problem[] = [];
    let lines = 0;
    let plies = 0;

    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(join(coursesDir, file), 'utf8'));
    } catch {
      problems.push({ file, message: 'course file is not valid JSON' });
      results.push({ entry, status: 'FAIL', lines, plies, problems, warnings });
      continue;
    }

    const structure = checkCourse(file, raw);
    problems.push(...structure.problems);
    warnings.push(...structure.warnings);
    if (structure.course?.id && structure.course.id !== entry.id) {
      warnings.push({ file, message: `course id "${structure.course.id}" differs from manifest id "${entry.id}"` });
    }

    if (structure.course) {
      lines = structure.course.lines.length;
      for (const line of structure.course.lines) {
        const replay = replayLine(file, line.id, line.plies);
        problems.push(...replay.problems);
        warnings.push(...replay.warnings);
        problems.push(...checkNotes(file, line.id, line.plies));
        plies += replay.pliesReplayed;
      }
    }

    results.push({ entry, status: problems.length > 0 ? 'FAIL' : 'PASS', lines, plies, problems, warnings });
  }

  return { results, manifestProblems: manifest.problems, manifestWarnings: manifest.warnings };
}