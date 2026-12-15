// Manifest integrity: parses manifest.json, checks entry uniqueness and the
// presence of every listed file, warns about invalid card FENs and course
// files that sit in the folder but are not published in the manifest.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseFen } from '../../src/chess/fen';
import type { ManifestEntry, Problem } from './types';

const MANIFEST = 'manifest.json';
/** JSON files in public/courses that are not opening courses. */
const NOT_COURSES = new Set([MANIFEST, 'puzzles.json']);

export interface ManifestCheck {
  entries: ManifestEntry[];
  problems: Problem[];
  warnings: Problem[];
}

export function checkManifest(coursesDir: string): ManifestCheck {
  const problems: Problem[] = [];
  const warnings: Problem[] = [];
  const entries: ManifestEntry[] = [];

  const manifestPath = join(coursesDir, MANIFEST);
  if (!existsSync(manifestPath)) {
    problems.push({ file: MANIFEST, message: 'manifest.json is missing' });
    return { entries, problems, warnings };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    problems.push({ file: MANIFEST, message: 'manifest.json is not valid JSON' });
    return { entries, problems, warnings };
  }

  const courses = (raw as { courses?: unknown }).courses;
  if (!Array.isArray(courses)) {
    problems.push({ file: MANIFEST, message: 'manifest.json has no "courses" array' });
    return { entries, problems, warnings };
  }

  const seenIds = new Set<string>();
  const seenFiles = new Set<string>();
  for (const item of courses) {
    const entry = item as Partial<ManifestEntry>;
    if (typeof entry?.id !== 'string' || typeof entry?.file !== 'string') {
      problems.push({ file: MANIFEST, message: `course entry without id/file: ${JSON.stringify(entry)}` });
      continue;
    }
    if (seenIds.has(entry.id)) {
      problems.push({ file: MANIFEST, message: `duplicate course id "${entry.id}"` });
      continue;
    }
    if (seenFiles.has(entry.file)) {
      problems.push({ file: MANIFEST, message: `course id "${entry.id}" points at already-listed file "${entry.file}"` });
      continue;
    }
    seenIds.add(entry.id);
    seenFiles.add(entry.file);
    if (!existsSync(join(coursesDir, entry.file))) {
      problems.push({ file: MANIFEST, message: `course id "${entry.id}" lists missing file "${entry.file}"` });
      continue;
    }
    if (typeof entry.fen === 'string' && entry.fen !== '' && !parseFen(entry.fen)) {
      warnings.push({ file: MANIFEST, message: `course id "${entry.id}" has an invalid card FEN "${entry.fen}"` });
    }
    entries.push({ id: entry.id, file: entry.file, name: entry.name, fen: entry.fen });
  }

  // Course files present on disk but not published in the manifest.
  for (const name of readdirSync(coursesDir)) {
    if (!name.endsWith('.json') || NOT_COURSES.has(name)) continue;
    if (!seenFiles.has(name)) {
      warnings.push({ file: name, message: 'course file exists but is not listed in manifest.json' });
    }
  }

  return { entries, problems, warnings };
}