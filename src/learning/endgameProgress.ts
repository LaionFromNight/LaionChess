const DONE_KEY = 'laionchess-endgames-done';

/** Ids of the endgames the user has completed. */
export function loadEndgamesDone(): Record<string, boolean> {
  try { return JSON.parse(localStorage.getItem(DONE_KEY) ?? '{}'); } catch { return {}; }
}

export function markEndgameDone(id: string): void {
  const done = loadEndgamesDone();
  done[id] = true;
  try { localStorage.setItem(DONE_KEY, JSON.stringify(done)); } catch { /* storage is full or blocked */ }
}
