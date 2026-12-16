// Daily-quiz engine (LC-76): deterministic daily pick, grading and the day
// streak. Selection and scoring are pure; the streak lives in localStorage
// behind guarded reads (the same pattern as courses/srs.ts — one key, tolerant).

import { QUIZ_QUESTIONS, type QuizQuestion } from '../data/quizQuestions';

/** Questions per daily set (the queue asks for a short 3–5 quiz). */
export const DAILY_SIZE = 4;

/** Deterministic UTC day number — everyone gets the same set on the same day. */
export function dayNumber(now = new Date()): number {
  const start = Date.UTC(now.getUTCFullYear(), 0, 0);
  return Math.floor((now.getTime() - start) / 86_400_000);
}

/** The daily set: DAILY_SIZE questions rotating through the pool by day. */
export function dailyQuestions(now = new Date()): QuizQuestion[] {
  const d = dayNumber(now);
  const n = QUIZ_QUESTIONS.length;
  const out: QuizQuestion[] = [];
  for (let i = 0; i < DAILY_SIZE; i++) {
    out.push(QUIZ_QUESTIONS[(((d * DAILY_SIZE) + i) % n + n) % n]);
  }
  return out;
}

export interface QuizResult {
  correct: number;
  total: number;
}

/** Grade answers (option index per question, null = skipped) against the set. */
export function grade(answers: Array<number | null>, qs: QuizQuestion[]): QuizResult {
  let correct = 0;
  qs.forEach((q, i) => { if (answers[i] === q.correct) correct++; });
  return { correct, total: qs.length };
}

export interface QuizStreak {
  /** UTC day number of the last completed quiz, null = never played. */
  lastDay: number | null;
  streak: number;
  best: number;
}

const KEY = 'laionchess-quiz-streak';

export function loadStreak(): QuizStreak {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as QuizStreak | null;
    if (raw && typeof raw.streak === 'number' && typeof raw.best === 'number') {
      return { lastDay: typeof raw.lastDay === 'number' ? raw.lastDay : null, streak: raw.streak, best: raw.best };
    }
    return { lastDay: null, streak: 0, best: 0 };
  } catch {
    return { lastDay: null, streak: 0, best: 0 };
  }
}

/** Record today's completion: extends the streak on consecutive days, once per day. */
export function recordResult(day: number): QuizStreak {
  const s = loadStreak();
  if (s.lastDay === day) return s;
  const streak = s.lastDay === day - 1 ? s.streak + 1 : 1;
  const next: QuizStreak = { lastDay: day, streak, best: Math.max(s.best, streak) };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  return next;
}