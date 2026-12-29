import { loadAchievementState } from '../achievements/achievementStore';
import { SEED_PLAYERS } from './leaderboardData';
import type { LeaderboardEntry, LeaderboardSort } from './types';

const NAME_STORAGE_KEY = 'laionchess_player_name_v1';

/** The name as it is stored and shown; an empty one becomes "You". */
function shownName(name: string): string {
  return name.trim() || 'You';
}

export function loadPlayerName(): string {
  try {
    return localStorage.getItem(NAME_STORAGE_KEY) || 'You';
  } catch {
    return 'You';
  }
}

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(NAME_STORAGE_KEY, shownName(name));
  } catch {
    // Ignore storage errors
  }
}

export function buildLeaderboard(playerName: string, sortBy: LeaderboardSort = 'rating'): LeaderboardEntry[] {
  const state = loadAchievementState();
  const badges = Object.keys(state.unlockedAt).length;
  const userRating = 800 + state.puzzlesSolved * 25 + badges * 35 + state.coursesViewed * 15;

  const currentUser: LeaderboardEntry = {
    id: 'current-user',
    name: shownName(playerName),
    rating: userRating,
    puzzlesSolved: state.puzzlesSolved,
    badges,
    isCurrentUser: true,
  };

  const all = [...SEED_PLAYERS, currentUser];
  return all.sort((a, b) => {
    if (sortBy === 'puzzles') return b.puzzlesSolved - a.puzzlesSolved;
    if (sortBy === 'badges') return b.badges - a.badges;
    return b.rating - a.rating;
  });
}
