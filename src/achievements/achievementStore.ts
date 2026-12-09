import { ACHIEVEMENTS } from './achievementsData';
import type { AchievementDefinition, AchievementProgressState } from './types';

const STORAGE_KEY = 'laionchess_achievements_v1';

const EMPTY_STATE: AchievementProgressState = {
  puzzlesSolved: 0,
  solvedPuzzleIds: [],
  solvedThemes: [],
  coursesViewed: 0,
  viewedCourseIds: [],
  unlockedAt: {},
};

export function loadAchievementState(): AchievementProgressState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_STATE, solvedPuzzleIds: [], solvedThemes: [], viewedCourseIds: [], unlockedAt: {} };
    const parsed = JSON.parse(raw) as Partial<AchievementProgressState>;
    return {
      puzzlesSolved: parsed.puzzlesSolved ?? 0,
      solvedPuzzleIds: Array.isArray(parsed.solvedPuzzleIds) ? parsed.solvedPuzzleIds : [],
      solvedThemes: Array.isArray(parsed.solvedThemes) ? parsed.solvedThemes : [],
      coursesViewed: parsed.coursesViewed ?? 0,
      viewedCourseIds: Array.isArray(parsed.viewedCourseIds) ? parsed.viewedCourseIds : [],
      unlockedAt: parsed.unlockedAt && typeof parsed.unlockedAt === 'object' ? parsed.unlockedAt : {},
    };
  } catch {
    return { ...EMPTY_STATE, solvedPuzzleIds: [], solvedThemes: [], viewedCourseIds: [], unlockedAt: {} };
  }
}

function saveAchievementState(state: AchievementProgressState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function getAchievementProgress(def: AchievementDefinition, state: AchievementProgressState): number {
  switch (def.id) {
    case 'first-puzzle':
    case 'puzzle-5':
    case 'puzzle-10':
    case 'puzzle-25':
    case 'puzzle-40':
      return state.puzzlesSolved;
    case 'back-rank-1':
      return state.solvedThemes.includes('back-rank') ? 1 : 0;
    case 'fork-1':
      return state.solvedThemes.includes('fork') ? 1 : 0;
    case 'pin-1':
      return state.solvedThemes.includes('pin') ? 1 : 0;
    case 'gambit-1':
      return state.solvedThemes.includes('gambit') ? 1 : 0;
    case 'endgame-1':
      return state.solvedThemes.includes('endgame') ? 1 : 0;
    case 'opening-trap-1':
      return state.solvedThemes.includes('opening-trap') ? 1 : 0;
    case 'mate-1':
      return state.solvedThemes.includes('mate') ? 1 : 0;
    case 'themes-3':
    case 'themes-6':
    case 'themes-10':
      return state.solvedThemes.length;
    case 'first-course':
    case 'course-3':
    case 'course-5':
    case 'course-10':
      return state.coursesViewed;
    case 'scholar':
    case 'veteran':
    case 'legend':
      return Object.keys(state.unlockedAt).length;
    default:
      return 0;
  }
}

function evaluateUnlocks(state: AchievementProgressState): AchievementProgressState {
  const now = new Date().toISOString();
  let changed = true;
  while (changed) {
    changed = false;
    for (const def of ACHIEVEMENTS) {
      if (state.unlockedAt[def.id]) continue;
      if (getAchievementProgress(def, state) >= def.target) {
        state.unlockedAt[def.id] = now;
        changed = true;
      }
    }
  }
  return state;
}

export function recordPuzzleSolved(puzzleId: string, theme?: string): AchievementProgressState {
  const state = loadAchievementState();
  if (!state.solvedPuzzleIds.includes(puzzleId)) {
    state.solvedPuzzleIds.push(puzzleId);
    state.puzzlesSolved = state.solvedPuzzleIds.length;
  }
  if (theme && !state.solvedThemes.includes(theme)) {
    state.solvedThemes.push(theme);
  }
  const updated = evaluateUnlocks(state);
  saveAchievementState(updated);
  return updated;
}

export function recordCourseViewed(courseId: string): AchievementProgressState {
  const state = loadAchievementState();
  if (!state.viewedCourseIds.includes(courseId)) {
    state.viewedCourseIds.push(courseId);
    state.coursesViewed = state.viewedCourseIds.length;
  }
  const updated = evaluateUnlocks(state);
  saveAchievementState(updated);
  return updated;
}
