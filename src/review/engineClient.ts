// Imperative Stockfish client for the game review's batch evals (LC-77). Spawns
// its OWN worker — the app's live-analysis singleton in src/board/engine.ts is
// bound to a React hook and a single pending position — and runs one search at
// a time through an internal queue. Results are White-relative centipawns:
// the contract src/review/engineEvals.ts expects.

/** Search budget per position; a reviewed game has dozens of plies, so keep it modest. */
const DEFAULT_SEARCH_MS = 500;
/** Centipawn stand-in for a forced mate, mirroring PvLine's ±99-pawn convention. */
const MATE_CP = 9900;
/** Hard ceiling before a silent worker is killed; a movetime search lands well under this. */
const SEARCH_TIMEOUT_MS = 15000;

interface ActiveSearch {
  whiteToMove: boolean;
  cp: number | null;
  resolve: (cp: number | null) => void;
  timer: ReturnType<typeof setTimeout>;
}

let worker: Worker | null = null;
let ready = false;
let readyWaiters: Array<() => void> = [];
let active: ActiveSearch | null = null;
/** Serialises searches so concurrent callers resolve in call order. */
let chain: Promise<void> = Promise.resolve();

function ensureWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(`${import.meta.env.BASE_URL}engine/stockfish.js`);
  w.onmessage = (ev: MessageEvent) => {
    const line = typeof ev.data === 'string' ? ev.data : (ev.data?.data ?? '');
    handleLine(line);
  };
  worker = w;
  ready = false;
  w.postMessage('uci');
  w.postMessage('isready');
  return w;
}

function handleLine(line: string) {
  if (line === 'uciok' || line === 'readyok') {
    if (!ready) {
      ready = true;
      const waiters = readyWaiters;
      readyWaiters = [];
      waiters.forEach((w) => w());
    }
    return;
  }
  if (!active) return;
  if (line.startsWith('bestmove')) {
    finish(active.cp);
    return;
  }
  if (!line.startsWith('info')) return;
  // Stockfish reports from the side-to-move's perspective; flip to White.
  const mate = Number(line.match(/score mate (-?\d+)/)?.[1] ?? NaN);
  if (!Number.isNaN(mate)) {
    active.cp = mateCp(active.whiteToMove, mate);
    return;
  }
  const cp = Number(line.match(/score cp (-?\d+)/)?.[1] ?? NaN);
  if (!Number.isNaN(cp)) active.cp = active.whiteToMove ? cp : -cp;
}

function mateCp(whiteToMove: boolean, stmMate: number): number {
  const whiteMate = whiteToMove ? stmMate : -stmMate;
  if (whiteMate === 0) return whiteToMove ? -MATE_CP : MATE_CP; // side to move is already mated
  return whiteMate > 0 ? MATE_CP : -MATE_CP;
}

function finish(cp: number | null) {
  if (!active) return;
  const { resolve, timer } = active;
  clearTimeout(timer);
  active = null;
  resolve(cp);
}

function searchOnce(fen: string, searchMs: number): Promise<number | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      // Worker went silent: kill it so the next search spawns a fresh one.
      worker?.terminate();
      worker = null;
      readyWaiters = [];
      finish(null);
    }, SEARCH_TIMEOUT_MS);
    active = { whiteToMove: fen.split(' ')[1] !== 'b', cp: null, resolve, timer };
    const w = ensureWorker();
    const dispatch = () => {
      w.postMessage(`position fen ${fen}`);
      w.postMessage(`go movetime ${searchMs}`);
    };
    if (ready) dispatch();
    else readyWaiters.push(dispatch);
  });
}

/**
 * Evaluate one position with Stockfish: White-relative centipawns (null = search
 * failed or timed out). Concurrent calls are serialised in call order, so the
 * caller does not need to await each search before starting the next.
 */
export function evaluateFen(fen: string, searchMs: number = DEFAULT_SEARCH_MS): Promise<number | null> {
  const run = chain.then(() => searchOnce(fen, searchMs));
  chain = run.then(() => undefined);
  return run;
}