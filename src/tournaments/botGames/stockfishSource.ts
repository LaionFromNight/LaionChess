// The production MoveSource for bot self-play: drives Stockfish for a move.
// It reuses the sparring engine session — the app's proven "Stockfish as a
// player" worker — so bot games don't spin up another engine. Bot games resolve
// after the human's match, when that session is idle, and ask for one move at a
// time, so the shared session is never contended.
import { sparringEngine, type SparringLevel } from '../../board/sparringEngine';
import type { BotLevel, MoveSource } from './types';

// sparringEngine.bestMove keys off skill + movetime; the label is display-only,
// so a bot game supplies a neutral one.
const toSparringLevel = (level: BotLevel): SparringLevel => ({
  label: '', skill: level.skill, movetime: level.movetime,
});

export const stockfishMoveSource: MoveSource = (fen, level) =>
  sparringEngine.bestMove(fen, toSparringLevel(level));
