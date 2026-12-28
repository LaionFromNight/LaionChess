import type { BlunderEvent, BlunderStats } from './types';

const STORAGE_KEY = 'laionchess_blunders_v1';
const MAX_EVENTS = 100;

export function loadBlunderEvents(): BlunderEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BlunderEvent[]) : [];
  } catch {
    return [];
  }
}

function saveBlunderEvents(events: BlunderEvent[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events.slice(0, MAX_EVENTS)));
  } catch {
    // Ignore storage quota errors
  }
}

/** Store the events of one game, newest game first, in place of what was stored for it before. */
export function replaceGameEvents(gameId: string, events: BlunderEvent[]): void {
  const others = loadBlunderEvents().filter((e) => e.gameId !== gameId);
  saveBlunderEvents([...events, ...others].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}

export function clearBlunderEvents(): void {
  saveBlunderEvents([]);
}

export function getBlunderStats(events: BlunderEvent[]): BlunderStats {
  if (events.length === 0) {
    return { total: 0, blunders: 0, mistakes: 0, inaccuracies: 0, avgDropCp: 0 };
  }
  let blunders = 0;
  let mistakes = 0;
  let inaccuracies = 0;
  let sumDrop = 0;

  for (const ev of events) {
    if (ev.severity === 'blunder') blunders += 1;
    else if (ev.severity === 'mistake') mistakes += 1;
    else inaccuracies += 1;
    sumDrop += ev.evalDropCp;
  }

  return {
    total: events.length,
    blunders,
    mistakes,
    inaccuracies,
    avgDropCp: Math.round(sumDrop / events.length),
  };
}
