// Move sounds via WebAudio synthesis (LC-89) — no audio assets: short tones
// distinguish move, capture and check. The AudioContext is created lazily on
// the first sound (browsers require a user gesture first — a played move is one).

import type { GameState, Position } from '../chess/types';

let ctx: AudioContext | null = null;
let enabled = true;
let volumePct = 70;

/** Gate all sounds — synced with the settings toggle. */
export function setSoundEnabled(on: boolean) { enabled = on; }

/** Scale all tones — synced with the settings volume slider (0–100). */
export function setSoundVolume(pct: number) { volumePct = Math.max(0, Math.min(100, pct)); }

function ensureCtx(): AudioContext | null {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return null;
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, ms: number, vol: number) {
  if (!enabled) return;
  const c = ensureCtx();
  if (!c) return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  const t = c.currentTime;
  gain.gain.setValueAtTime(vol * volumePct / 100, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(t);
  osc.stop(t + ms / 1000 + 0.02);
}

/** Quiet mid tone — a plain move. */
export function playMove() { tone(392, 70, 0.06); }
/** Lower, fuller thud — a capture. */
export function playCapture() { tone(196, 110, 0.09); }
/** Higher alert — a move that gives check. */
export function playCheck() { tone(587, 140, 0.08); }

/**
 * Play the sound a move deserves: check > capture > plain move. `before` is
 * the position prior to the move; an en passant counts as a capture (the
 * captured pawn is not on the destination square).
 */
export function playForMove(before: GameState, after: GameState, from: Position, to: Position): void {
  const mover = before.board[from.row][from.col];
  const capture = !!before.board[to.row][to.col]
    || (mover?.type === 'pawn' && from.col !== to.col); // en passant
  if (after.isCheck) playCheck();
  else if (capture) playCapture();
  else playMove();
}