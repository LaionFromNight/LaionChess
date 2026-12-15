// Bot-vs-bot tournament games: play legal Stockfish self-games within a limited
// budget and record them so each result can be reproduced. One responsibility per
// file; this main file wires the parts and exposes the module's public surface.
export { playBotGame } from './selfPlay';
export { replayBotGame } from './record';
export { botLevelFor, BOT_GAME_MOVETIME_MS } from './profile';
export { stockfishMoveSource } from './stockfishSource';
export type { BotLevel, BotPlayer, MoveSource, SelfPlayResult, ReplayOutcome } from './types';
