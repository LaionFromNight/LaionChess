// Course-file structure: schema recognition, normalization of both supported
// schemas to one shape, duplicate line ids, empty lines and plies without SAN.

import type { NormalizedCourse, NormalizedLine, NormalizedPly, Problem } from './types';

const COURSE_SCHEMA = 'laionchess.course.v1';
const FOLDED_SCHEMA = 'laionchess.folded-opening.v1';

export interface CourseCheck {
  course?: NormalizedCourse;
  problems: Problem[];
  warnings: Problem[];
}

export function checkCourse(file: string, raw: unknown): CourseCheck {
  const problems: Problem[] = [];
  const warnings: Problem[] = [];
  const data = raw as Record<string, unknown> | null;

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    problems.push({ file, message: 'course file is not a JSON object' });
    return { problems, warnings };
  }

  // The app's normalize() treats every non-folded file as course.v1, so a
  // missing schema is tolerated the same way here — with a warning. An
  // unknown non-empty schema string is a real error.
  const schema = data.schema;
  if (schema === undefined || schema === '') {
    warnings.push({ file, message: `no schema field, treated as "${COURSE_SCHEMA}"` });
  } else if (schema !== COURSE_SCHEMA && schema !== FOLDED_SCHEMA) {
    problems.push({ file, message: `unknown schema ${JSON.stringify(schema)} (expected "${COURSE_SCHEMA}" or "${FOLDED_SCHEMA}")` });
    return { problems, warnings };
  }

  const rawLines = data.lines;
  if (!Array.isArray(rawLines) || rawLines.length === 0) {
    problems.push({ file, message: 'course has no lines' });
    return { problems, warnings };
  }

  const lines: NormalizedLine[] = [];
  const seenLineIds = new Set<string>();

  rawLines.forEach((rawLine, li) => {
    const line = rawLine as Record<string, unknown>;
    const lineId = typeof line?.id === 'string' && line.id !== '' ? line.id : `#${li + 1}`;

    if (seenLineIds.has(lineId)) {
      problems.push({ file, lineId, message: 'duplicate line id in course' });
      return;
    }
    seenLineIds.add(lineId);

    const rawPlies = schema === FOLDED_SCHEMA
      ? (Array.isArray(line.moves) ? line.moves : [])
      : (Array.isArray(line.plies) ? line.plies : []);

    if (rawPlies.length === 0) {
      problems.push({ file, lineId, message: 'line has no plies' });
      return;
    }

    const plies: NormalizedPly[] = [];
    rawPlies.forEach((rawPly, pi) => {
      const ply = rawPly as Record<string, unknown>;
      if (typeof ply?.san !== 'string' || ply.san.trim() === '') {
        problems.push({ file, lineId, ply: pi + 1, message: 'ply has no SAN' });
        return;
      }
      plies.push({
        san: ply.san,
        from: typeof ply.from === 'string' ? ply.from : undefined,
        to: typeof ply.to === 'string' ? ply.to : undefined,
      });
    });

    lines.push({ id: lineId, plies });
  });

  return {
    course: { id: typeof data.id === 'string' ? data.id : undefined, lines },
    problems,
    warnings,
  };
}