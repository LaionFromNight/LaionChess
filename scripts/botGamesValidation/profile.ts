// Verifies the strength mapping: a bot's rating picks its Stockfish skill level,
// higher ratings play no weaker, and every game uses the same limited per-move budget.
import { botLevelFor, BOT_GAME_MOVETIME_MS } from '../../src/tournaments/botGames/profile';
import { assert, assertEq, check } from './harness';
import type { CaseResult } from './types';

// The three tournament bots and their ratings (from createRoundRobinTournament).
const MORPHY = 1150;
const CAPABLANCA = 1320;
const TAL = 1450;

export function runProfileCases(): CaseResult[] {
  return [
    check('profile', 'MorphyBot (1150) plays at skill 1', () => {
      assertEq(botLevelFor(MORPHY).skill, 1, 'skill');
    }),
    check('profile', 'CapablancaBot (1320) plays at skill 9', () => {
      assertEq(botLevelFor(CAPABLANCA).skill, 9, 'skill');
    }),
    check('profile', 'TalBot (1450) plays at skill 13', () => {
      assertEq(botLevelFor(TAL).skill, 13, 'skill');
    }),
    check('profile', 'strength never decreases as rating rises', () => {
      assert(botLevelFor(MORPHY).skill <= botLevelFor(CAPABLANCA).skill, 'Morphy <= Capablanca');
      assert(botLevelFor(CAPABLANCA).skill <= botLevelFor(TAL).skill, 'Capablanca <= Tal');
    }),
    check('profile', 'every bot game uses the same limited per-move budget', () => {
      assertEq(botLevelFor(MORPHY).movetime, BOT_GAME_MOVETIME_MS, 'Morphy movetime');
      assertEq(botLevelFor(CAPABLANCA).movetime, BOT_GAME_MOVETIME_MS, 'Capablanca movetime');
      assertEq(botLevelFor(TAL).movetime, BOT_GAME_MOVETIME_MS, 'Tal movetime');
      assert(BOT_GAME_MOVETIME_MS > 0 && BOT_GAME_MOVETIME_MS <= 1000, 'budget is small (limited)');
    }),
  ];
}
