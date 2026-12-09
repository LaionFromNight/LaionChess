import { classifyEvalDrop } from './blunderDetector';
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

export function recordBlunderIfSignificant(input: {
  moveSan: string;
  bestMoveSan?: string;
  evalDropCp: number;
  fen: string;
  source: BlunderEvent['source'];
}): BlunderEvent | null {
  const severity = classifyEvalDrop(input.evalDropCp);
  if (!severity) return null;

  const event: BlunderEvent = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    moveSan: input.moveSan,
    bestMoveSan: input.bestMoveSan,
    evalDropCp: Math.round(input.evalDropCp),
    severity,
    fen: input.fen,
    source: input.source,
    createdAt: new Date().toISOString(),
  };

  const existing = loadBlunderEvents();
  saveBlunderEvents([event, ...existing]);
  return event;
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
