// Today's daily-puzzle record: which puzzle was solved today, when and in how
// many user moves. Stored per calendar day (local time) so a refresh — or a
// second visit — keeps showing that today's puzzle is already done.

export interface DailyPuzzleRecord {
  puzzleId: string;
  solvedAt: number;
  moves: number;
}

const KEY = 'laionchess-daily-puzzle-';

/** Local calendar day as YYYY-MM-DD. */
export function todayKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadDailyRecord(day: string = todayKey()): DailyPuzzleRecord | null {
  try {
    const raw = localStorage.getItem(KEY + day);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DailyPuzzleRecord>;
    if (typeof parsed?.puzzleId !== 'string' || typeof parsed?.solvedAt !== 'number') return null;
    return { puzzleId: parsed.puzzleId, solvedAt: parsed.solvedAt, moves: parsed.moves ?? 0 };
  } catch {
    return null;
  }
}

export function saveDailySolved(puzzleId: string, moves: number, now: Date = new Date()): DailyPuzzleRecord {
  const record: DailyPuzzleRecord = { puzzleId, solvedAt: now.getTime(), moves };
  try {
    localStorage.setItem(KEY + todayKey(now), JSON.stringify(record));
  } catch { /* storage full or blocked — the status just won't persist */ }
  return record;
}