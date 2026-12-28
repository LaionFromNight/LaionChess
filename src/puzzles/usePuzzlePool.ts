import { useEffect, useState } from 'react';
import msgs from '../locales/puzzlePool/en.json';
import { loadPuzzles } from './puzzlePool';
import type { Puzzle } from './types';

const LOADING: Puzzle[] = [];

/** The puzzle pool for a view: empty while it loads; `loadError` is ready to show. */
export function usePuzzlePool(): { pool: Puzzle[]; loadError: string | null } {
  const [pool, setPool] = useState<Puzzle[]>(LOADING);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadPuzzles().then(
      (puzzles) => { if (alive) setPool(puzzles); },
      () => { if (alive) setLoadError(msgs.loadFailed); },
    );
    return () => { alive = false; };
  }, []);
  return { pool, loadError };
}
