// Shared contract between the course-validation parts. One shape, typed once.

/** A single finding: which file, which line, which half-move, what is wrong. */
export interface Problem {
  file: string;
  lineId?: string;
  ply?: number; // 1-based half-move within the line
  message: string;
}

/** One entry of public/courses/manifest.json. */
export interface ManifestEntry {
  id: string;
  file: string;
  name?: string;
  fen?: string;
}

/** One ply after normalizing both course schemas to a common shape. */
export interface NormalizedPly {
  san: string;
  from?: string; // advisory hint from the data file
  to?: string;
  note?: string;
}

/** One line after normalizing both course schemas to a common shape. */
export interface NormalizedLine {
  id: string;
  plies: NormalizedPly[];
}

/** A course file reduced to what validation needs. */
export interface NormalizedCourse {
  id?: string;
  lines: NormalizedLine[];
}

/** Outcome for one manifest entry. */
export interface CourseResult {
  entry: ManifestEntry;
  status: 'PASS' | 'FAIL';
  lines: number;
  plies: number;
  problems: Problem[];
  warnings: Problem[];
}

/** The whole run: per-course results plus manifest-level findings. */
export interface ValidationReport {
  results: CourseResult[];
  manifestProblems: Problem[];
  manifestWarnings: Problem[];
}