// Batch engine evaluation for the game review (LC-77). Pure orchestration: a
// cancellable sequential queue over an injected per-position eval function with
// progress reporting. The actual engine client (Stockfish worker) is supplied by
// the caller; tests drive this with a fake eval — no browser, no worker needed.

export interface EvalProgress {
  done: number;
  total: number;
}

/**
 * Per-position eval: centipawns from WHITE's perspective (null = unavailable).
 * Perspective conversion (Stockfish reports from the side-to-move's view) and
 * the search budget live in the client the caller injects — not here.
 */
export type EvalOne = (fen: string) => Promise<number | null>;

export interface BatchOptions {
  /** Called after each position; `done` counts up to `total`, `evals` holds the results so far. */
  onProgress?: (p: EvalProgress, evals: ReadonlyArray<number | null>) => void;
  /** Checked before each position — return true to abort (kept evals stay). */
  isCancelled?: () => boolean;
}

export interface BatchResult {
  /** One eval per input fen (null = cancelled, failed, or unavailable). */
  evals: Array<number | null>;
  cancelled: boolean;
}

/** Evaluate fens strictly sequentially (one engine worker), reporting progress. */
export async function evaluateBatch(
  fens: string[], evalOne: EvalOne, opts: BatchOptions = {},
): Promise<BatchResult> {
  const evals: Array<number | null> = new Array(fens.length).fill(null);
  let cancelled = false;
  for (let i = 0; i < fens.length; i++) {
    if (opts.isCancelled?.()) { cancelled = true; break; }
    try {
      evals[i] = await evalOne(fens[i]);
    } catch {
      evals[i] = null; // engine hiccup on one position — keep going
    }
    opts.onProgress?.({ done: i + 1, total: fens.length }, evals);
  }
  if (!cancelled && opts.isCancelled?.()) cancelled = true;
  return { evals, cancelled };
}