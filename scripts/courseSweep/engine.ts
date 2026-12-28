// The app's own Stockfish build, run as a separate process and driven over UCI.

import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const MATE_CP = 10_000;

export interface Verdict {
  /** Centipawns for the side to move. */
  cp: number;
  best: string;
}

export interface Engine {
  judge(fen: string, ms: number): Promise<Verdict>;
  quit(): void;
}

export function startEngine(path: string): Engine {
  const child = spawn(process.execPath, [path], { stdio: ['pipe', 'pipe', 'ignore'] });
  let pending: { cp: number; resolve: (v: Verdict) => void; reject: (e: Error) => void } | null = null;

  createInterface({ input: child.stdout }).on('line', (line) => {
    if (!pending) return;
    const score = /score (cp|mate) (-?\d+)/.exec(line);
    if (score) pending.cp = score[1] === 'mate' ? Math.sign(Number(score[2])) * MATE_CP : Number(score[2]);
    if (!line.startsWith('bestmove')) return;
    pending.resolve({ cp: pending.cp, best: line.split(' ')[1] });
    pending = null;
  });
  child.on('exit', () => pending?.reject(new Error(`the engine stopped: ${path}`)));

  return {
    judge: (fen, ms) => new Promise((resolve, reject) => {
      pending = { cp: 0, resolve, reject };
      child.stdin.write(`position fen ${fen}\ngo movetime ${ms}\n`);
    }),
    quit: () => { child.kill(); },
  };
}
