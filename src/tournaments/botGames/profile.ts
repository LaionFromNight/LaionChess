// Maps a bot's rating to the Stockfish strength it plays at in tournament
// self-games. Higher rating → higher Skill Level, so the table standings reflect
// real engine strength. The budget is deliberately small ("limited budget"):
// games finish in seconds instead of the minutes a full-strength search would take.
import type { BotLevel } from './types';

/** Per-move search budget for every bot game (ms). Small on purpose. */
export const BOT_GAME_MOVETIME_MS = 100;

// Skill Level tiers (Stockfish skill is 0–20). First tier whose minRating the
// bot's rating reaches wins; ordered lowest first.
const SKILL_TIERS: Array<{ minRating: number; skill: number }> = [
  { minRating: 0, skill: 1 },
  { minRating: 1200, skill: 5 },
  { minRating: 1300, skill: 9 },
  { minRating: 1400, skill: 13 },
];

export function botLevelFor(rating: number): BotLevel {
  let skill = SKILL_TIERS[0].skill;
  for (const tier of SKILL_TIERS) {
    if (rating >= tier.minRating) skill = tier.skill;
  }
  return { skill, movetime: BOT_GAME_MOVETIME_MS };
}
