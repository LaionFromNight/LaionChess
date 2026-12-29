/**
 * Trainer session flow (LC-122 refactor — pure move out of TrainerView):
 * history, modes, SRS/progress/stats, the opponent/demo reply loops, undo,
 * hints and the keyboard-driven line flow. TrainerView keeps the rendering
 * and the board aids; this hook owns the session state machine.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { GameState, Position } from '../chess/types';
import { createInitialState, executeMove, getLegalMoves } from '../chess/logic';
import { resolvePly, type ResolvedMove } from '../board/topArrows';
import { playForMove } from '../sound/soundEngine';
import type { BoardArrow } from '../components/Board';
import type { AnimPiece } from '../components/AnimatedPiece';
import { ARROW } from '../board/arrowPalette';
import { useSettings } from '../settings/useSettings';
import type { Course, CoursePly } from '../courses/useCourses';
import trainerMessages from '../locales/trainer/en.json';
import {
  loadProgress, saveProgress, countDone, type Progress, type TrainerMode,
} from '../courses/progress';
import { loadSrs, reviewLine, seedLine, dueIds, type SrsState } from '../courses/srs';
import {
  type DrillScope, drillPool, drillPoolLines, isAlternateLine, branchOptions,
  loadDrillScope, saveDrillScope,
} from '../courses/repertoire';

export interface HistEntry {
  state: GameState;
  move: { from: Position; to: Position } | null;
  san: string | null;
}

interface SessionStats { lines: number; clean: number; correct: number; wrong: number }
const EMPTY_SESSION: SessionStats = { lines: 0, clean: 0, correct: 0, wrong: 0 };

const HINT_COLOR = ARROW.green;
const REVEAL_COLOR = ARROW.gold;
const OPPONENT_DELAY = 480;
/** Pause before a clean drill run rolls into the next random line. */
const AUTO_NEXT_MS = 1800;
/** A failed drill line comes back after this many other lines (spaced retry). */
const RETRY_GAP = 2;
/** Demo intro card dwell time before the next card / the demo start. */
const INTRO_STEP_MS = 1800;
/** Demo coaching: the piece + the move to play are shown before it animates. */
const COACH_MS = 900;

function bestStreakKey(courseId: string) { return `laionchess-drill-best-${courseId}`; }
function loadBestStreak(courseId: string): number {
  try { return Number(localStorage.getItem(bestStreakKey(courseId))) || 0; } catch { return 0; }
}
function saveBestStreak(courseId: string, n: number) {
  try { localStorage.setItem(bestStreakKey(courseId), String(n)); } catch { /* ignore */ }
}

function legalTargets(state: GameState, from: Position): Position[] {
  return getLegalMoves(
    state.board, from, state.enPassantTarget,
    state.whiteCanCastleKingside, state.whiteCanCastleQueenside,
    state.blackCanCastleKingside, state.blackCanCastleQueenside,
  );
}

const same = (a: Position | null | undefined, b: Position | null | undefined) =>
  !!a && !!b && a.row === b.row && a.col === b.col;

export interface TrainerSessionOptions {
  /** False while the trainer is kept mounted but hidden (keyboard off). */
  active: boolean;
  /** Open straight into this mode (Home's "review due lines" opens Drill). */
  startMode: TrainerMode;
  /** Open straight into this line (cross-course review sessions). */
  startLineId?: string;
  /** Called once per mount when the opened line finishes, with a clean-run flag. */
  onLineFinished?: (flawless: boolean) => void;
}

export function useTrainerSession(course: Course, opts: TrainerSessionOptions) {
  const { active, startMode, startLineId, onLineFinished } = opts;
  // Review sessions advance the queue on line finish; keep the callback in a
  // ref so finishLine's dependency list stays stable, and fire it at most
  // once per mount so re-running the line cannot advance the queue twice.
  const onLineFinishedRef = useRef(onLineFinished);
  useLayoutEffect(() => { onLineFinishedRef.current = onLineFinished; });
  const lineNotifiedRef = useRef(false);
  const { settings } = useSettings();
  const userColor = course.playAs === 'w' ? 'white' : 'black';

  const [mode, setMode] = useState<TrainerMode>('learn');
  const [lineIdx, setLineIdx] = useState(0);
  const [scope, setScope] = useState<DrillScope>(() => loadDrillScope(course.id));
  const [progress, setProgress] = useState<Progress>(() => loadProgress(course.id));
  const [srs, setSrs] = useState<SrsState>(() => loadSrs(course.id));
  const srsRef = useRef(srs);
  useLayoutEffect(() => { srsRef.current = srs; }, [srs]);

  // board / flow state
  const [hist, setHist] = useState<HistEntry[]>(() => [{ state: createInitialState(), move: null, san: null }]);
  const [viewIdx, setViewIdx] = useState<number | null>(null); // null = live position
  const [selected, setSelected] = useState<Position | null>(null);
  const [done, setDone] = useState(false);
  const [lineFailed, setLineFailed] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [hintUsed, setHintUsed] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; sub?: string; tone?: 'ok' | 'bad' | 'info' }>({ text: '' });
  const [wrongSquare, setWrongSquare] = useState<Position | null>(null);
  const [animPiece, setAnimPiece] = useState<AnimPiece | null>(null);
  const [hintArrow, setHintArrow] = useState<BoardArrow | null>(null);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(() => loadBestStreak(course.id));
  const [session, setSession] = useState<SessionStats>(EMPTY_SESSION);
  /** Progressive hint: glow on the piece that should move (before the full arrow). */
  const [pieceHint, setPieceHint] = useState<Position | null>(null);
  /** ✓ / ✗ badge on the square just played. */
  const [moveMark, setMoveMark] = useState<{ pos: Position; ok: boolean; key: number } | null>(null);
  /** The on-board result card can be dismissed to look at the final position. */
  const [resultHidden, setResultHidden] = useState(false);
  /** Auto-advance after a clean drill run (user can pause it). */
  const [autoNext, setAutoNext] = useState(true);
  /** Demo intro card step: 0 = none, 1–3 = the card sequence before the demo. */
  const [introStep, setIntroStep] = useState(0);

  const ply = hist.length - 1;
  const gameState = hist[ply].state;

  // refs for timeout-safe imperative flow (avoid stale closures in setTimeout)
  const stateRef = useRef(gameState);
  const plyRef = useRef(0);
  /** SANs of the moves played so far — ref mirror of hist, fresh inside the
   *  later()-scheduled reply/demo timers (their closures capture stale hist). */
  const sansRef = useRef<string[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const doneRef = useRef(false);
  const modeRef = useRef(mode);
  const mistakesRef = useRef(0);
  const plyMistakesRef = useRef(0);
  const hintUsedRef = useRef(false);
  const arrowsRef = useRef(settings.arrows);
  const lineIdxRef = useRef(lineIdx);
  const retryRef = useRef<Array<{ idx: number; due: number }>>([]);
  const drillPlayedRef = useRef(0);
  const markSeq = useRef(0);
  const streakRef = useRef(0);
  const bestStreakRef = useRef(bestStreak);
  const scopeRef = useRef<DrillScope>(scope);
  useLayoutEffect(() => {
    arrowsRef.current = settings.arrows;
    scopeRef.current = scope;
  }, [settings.arrows, scope]);

  const line = course.lines[lineIdx] ?? course.lines[0];
  const lineAt = useCallback((idx: number) => course.lines[idx] ?? course.lines[0], [course.lines]);

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);
  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);

  const isUserPly = useCallback((i: number) => ((i % 2 === 0) ? 'white' : 'black') === userColor, [userColor]);
  const userMovesTotal = useMemo(() => line.plies.reduce((n, _, i) => n + (isUserPly(i) ? 1 : 0), 0), [line, isUserPly]);
  const userMovesDone = useMemo(() => {
    let n = 0;
    for (let i = 0; i < ply; i++) if (isUserPly(i)) n++;
    return n;
  }, [ply, isUserPly]);

  const commit = useCallback((state: GameState, mv: ResolvedMove, san: string) => {
    const before = stateRef.current;
    stateRef.current = state;
    plyRef.current += 1;
    sansRef.current.push(san);
    setHist(h => [...h, { state, move: { from: mv.from, to: mv.to }, san }]);
    setViewIdx(null);
    // Move sounds in every trainer mode (demo, learn, practice, drill).
    playForMove(before, state, mv.from, mv.to);
  }, []);

  const pickDrillIdx = useCallback((exclude: number, prog: Progress) => {
    // The pool respects the repertoire scope chosen for this session.
    const poolIdx = drillPool(course, scopeRef.current);
    if (poolIdx.length <= 1) return poolIdx[0] ?? 0;
    const inPool = new Set(poolIdx);
    // Spaced retry: a line you stumbled on comes back a couple of lines later.
    const due = retryRef.current.find(r => r.due <= drillPlayedRef.current && r.idx !== exclude && inPool.has(r.idx));
    if (due) return due.idx;
    // Then lines the spaced-repetition schedule says are due.
    const dueNow = new Set(dueIds(course, srsRef.current));
    const srsDue = poolIdx.filter(i => i !== exclude && dueNow.has(course.lines[i].id));
    if (srsDue.length) return srsDue[Math.floor(Math.random() * srsDue.length)];
    const queued = new Set(retryRef.current.map(r => r.idx));
    const all = poolIdx.filter(i => i !== exclude);
    const fresh = all.filter(i => !prog.drill[course.lines[i].id] && !queued.has(i));
    const rest = all.filter(i => !queued.has(i));
    const pool = fresh.length ? fresh : rest.length ? rest : all;
    return pool[Math.floor(Math.random() * pool.length)];
  }, [course]);

  const flashMark = useCallback((pos: Position, ok: boolean) => {
    markSeq.current += 1;
    setMoveMark({ pos, ok, key: markSeq.current });
  }, []);

  const finishLine = useCallback(() => {
    doneRef.current = true;
    setDone(true);
    setSelected(null);
    setHintArrow(null);
    const m = modeRef.current;
    const ln = lineAt(lineIdxRef.current);
    const mk = mistakesRef.current;
    const flawless = mk === 0 && !hintUsedRef.current;
    setProgress(prev => {
      const next: Progress = { learn: { ...prev.learn }, practice: { ...prev.practice }, drill: { ...prev.drill }, play: { ...prev.play } };
      // Drill only counts a line once it is played cleanly.
      if (m !== 'drill' || flawless) next[m][ln.id] = true;
      saveProgress(course.id, next);
      return next;
    });
    // Watching a demo doesn't touch the spaced-repetition schedule.
    if (m !== 'play') setSrs(m === 'learn' ? seedLine(course.id, ln.id) : reviewLine(course.id, ln.id, flawless));
    if (onLineFinishedRef.current && !lineNotifiedRef.current) {
      lineNotifiedRef.current = true;
      onLineFinishedRef.current(flawless);
    }
    if (m === 'drill') {
      drillPlayedRef.current += 1;
      const idx = lineIdxRef.current;
      retryRef.current = retryRef.current.filter(r => r.idx !== idx);
      if (!flawless) retryRef.current.push({ idx, due: drillPlayedRef.current + RETRY_GAP });
      setSession(s => ({ ...s, lines: s.lines + 1, clean: s.clean + (flawless ? 1 : 0) }));
      const nextStreak = flawless ? streakRef.current + 1 : 0;
      streakRef.current = nextStreak;
      setStreak(nextStreak);
      if (nextStreak > bestStreakRef.current) {
        bestStreakRef.current = nextStreak;
        setBestStreak(nextStreak);
        saveBestStreak(course.id, nextStreak);
      }
    }
    setFeedback({
      text: m === 'play' ? trainerMessages.demoDone
        : flawless ? 'Flawless — the line is yours.'
        : m === 'drill' ? 'Line complete. It will come back in a couple of lines for another try.' : 'Line complete. Run it again to make it stick.',
      sub: mk ? `${mk} mistake${mk > 1 ? 's' : ''}${hintUsedRef.current ? ' · hint used' : ''}` : (hintUsedRef.current ? 'Hint used' : 'No mistakes'),
      tone: flawless ? 'ok' : 'info',
    });
  }, [lineAt, course.id]);

  const promptUser = useCallback((expected: CoursePly, mv: ResolvedMove) => {
    plyMistakesRef.current = 0;
    setPieceHint(null);
    if (modeRef.current === 'learn') {
      setFeedback({ text: expected.note || 'Your move — find it.', sub: `Play ${expected.san}`, tone: 'info' });
      setHintArrow(arrowsRef.current ? { from: mv.from, to: mv.to, color: HINT_COLOR, width: 2.4 } : null);
    } else {
      const mk = mistakesRef.current;
      const text = modeRef.current === 'drill' ? 'Your move — what does the repertoire say?' : 'Your move — recall the line.';
      let sub = mk ? `${mk} mistake${mk > 1 ? 's' : ''} so far` : '';
      if (modeRef.current === 'drill') {
        // A divergence point has more than one right answer — say which branch
        // the run is on, so the blind question still distinguishes the branch.
        const opts = branchOptions(course, stateRef.current, sansRef.current, plyRef.current);
        const distinct = new Set(opts.map(o => `${o.move.from.row}${o.move.from.col}${o.move.to.row}${o.move.to.col}`));
        if (distinct.size > 1) {
          const label = trainerMessages.drillBranchOn.replace('{line}', lineAt(lineIdxRef.current).name);
          sub = sub ? `${label} · ${sub}` : label;
        }
      }
      setFeedback({ text, sub, tone: 'info' });
      setHintArrow(null);
    }
  }, [course, lineAt]);

  // Plays consecutive opponent plies, then prompts the user (or finishes the line).
  const replyLoop = useCallback(() => {
    const ln = lineAt(lineIdxRef.current);
    const run = () => {
      if (doneRef.current) return;
      const i = plyRef.current;
      const expected = ln.plies[i];
      if (!expected) { finishLine(); return; }
      const state = stateRef.current;
      const mv = resolvePly(state, expected);
      if (!mv || state.board[mv.from.row][mv.from.col]?.color !== state.currentTurn
        || !legalTargets(state, mv.from).some(to => same(to, mv.to))) {
        doneRef.current = true;
        setLineFailed(true);
        setSelected(null);
        setHintArrow(null);
        setFeedback({ text: trainerMessages.invalidMove, sub: expected.san, tone: 'bad' });
        return;
      }
      if (state.currentTurn === userColor) { promptUser(expected, mv); return; }
      later(() => {
        if (doneRef.current) return;
        const piece = stateRef.current.board[mv.from.row][mv.from.col];
        if (piece) setAnimPiece({ piece, from: mv.from, to: mv.to });
        const next = executeMove(stateRef.current, mv.from, mv.to, mv.promotionPiece);
        commit(next, mv, expected.san);
        run();
      }, OPPONENT_DELAY);
    };
    run();
  }, [lineAt, userColor, finishLine, commit, promptUser, later]);

  // Demo mode: the line plays itself — both sides, animated, for watching.
  // Coaching: before every ply the piece glows and an arrow marks the move to
  // play (COACH_MS), so a recording reads as "this is the move" → then it moves.
  const demoLoop = useCallback(() => {
    const ln = lineAt(lineIdxRef.current);
    const run = () => {
      if (doneRef.current) return;
      const i = plyRef.current;
      const expected = ln.plies[i];
      if (!expected) { finishLine(); return; }
      const state = stateRef.current;
      const mv = resolvePly(state, expected);
      if (!mv || state.board[mv.from.row][mv.from.col]?.color !== state.currentTurn
        || !legalTargets(state, mv.from).some(to => same(to, mv.to))) {
        doneRef.current = true;
        setLineFailed(true);
        setSelected(null);
        setHintArrow(null);
        setFeedback({ text: trainerMessages.invalidMove, sub: expected.san, tone: 'bad' });
        return;
      }
      setPieceHint(mv.from);
      setHintArrow({ from: mv.from, to: mv.to, color: REVEAL_COLOR, width: 2.6 });
      later(() => {
        if (doneRef.current) return;
        const piece = stateRef.current.board[mv.from.row][mv.from.col];
        if (piece) setAnimPiece({ piece, from: mv.from, to: mv.to });
        const next = executeMove(stateRef.current, mv.from, mv.to, mv.promotionPiece);
        setPieceHint(null);
        setHintArrow(null);
        commit(next, mv, expected.san);
        run();
      }, COACH_MS);
    };
    run();
  }, [lineAt, finishLine, commit, later]);

  /** Intro card sequence for demo mode, then the line plays itself. */
  const startIntroDemo = useCallback(() => {
    setIntroStep(1);
    later(() => setIntroStep(2), INTRO_STEP_MS);
    later(() => setIntroStep(3), INTRO_STEP_MS * 2);
    later(() => { setIntroStep(0); demoLoop(); }, INTRO_STEP_MS * 3);
  }, [demoLoop, later]);

  const startLine = useCallback((idx: number, m: TrainerMode) => {
    clearTimers();
    doneRef.current = false;
    lineIdxRef.current = idx;
    modeRef.current = m;
    mistakesRef.current = 0;
    plyMistakesRef.current = 0;
    hintUsedRef.current = false;
    const fresh = createInitialState();
    stateRef.current = fresh;
    plyRef.current = 0;
    sansRef.current = [];
    setHist([{ state: fresh, move: null, san: null }]);
    setViewIdx(null);
    setLineIdx(idx);
    setMode(m);
    setSelected(null);
    setDone(false);
    setLineFailed(false);
    setMistakes(0);
    setHintUsed(false);
    setWrongSquare(null);
    setAnimPiece(null);
    setHintArrow(null);
    setPieceHint(null);
    setMoveMark(null);
    setResultHidden(false);
    setAutoNext(true);
    setIntroStep(0);
    setFeedback({ text: m === 'drill' ? 'A random line from the course — play your repertoire.' : 'Get ready…', tone: 'info' });
    if (m === 'play') startIntroDemo();
    else later(() => replyLoop(), 0);
  }, [clearTimers, replyLoop, later, startIntroDemo]);

  // (re)start whenever the course changes
  useEffect(() => {
    setProgress(loadProgress(course.id));
    setStreak(0);
    streakRef.current = 0;
    bestStreakRef.current = loadBestStreak(course.id);
    setBestStreak(bestStreakRef.current);
    setSession(EMPTY_SESSION);
    retryRef.current = [];
    drillPlayedRef.current = 0;
    const fresh = loadSrs(course.id);
    setSrs(fresh);
    srsRef.current = fresh;
    const sc = loadDrillScope(course.id);
    setScope(sc);
    scopeRef.current = sc;
    lineNotifiedRef.current = false;
    if (startMode === 'drill') startLine(pickDrillIdx(-1, loadProgress(course.id)), 'drill');
    else if (startLineId) {
      const idx = course.lines.findIndex(l => l.id === startLineId);
      startLine(idx >= 0 ? idx : 0, startMode);
    }
    else startLine(0, startMode);
    return clearTimers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course.id, startMode, startLineId]);

  const playUserMove = useCallback((mv: ResolvedMove) => {
    const expected = lineAt(lineIdxRef.current).plies[plyRef.current];
    const piece = stateRef.current.board[mv.from.row][mv.from.col];
    if (piece) setAnimPiece({ piece, from: mv.from, to: mv.to });
    const next = executeMove(stateRef.current, mv.from, mv.to, mv.promotionPiece);
    commit(next, mv, expected?.san ?? '');
    setSelected(null);
    setHintArrow(null);
    setPieceHint(null);
    if (modeRef.current !== 'learn') {
      flashMark(mv.to, true);
      setSession(s => ({ ...s, correct: s.correct + 1 }));
    }
    setFeedback({ text: 'Correct.', tone: 'ok' });
    replyLoop();
  }, [commit, replyLoop, lineAt, flashMark]);

  const wrongMove = useCallback((sq: Position) => {
    mistakesRef.current += 1;
    plyMistakesRef.current += 1;
    setMistakes(mistakesRef.current);
    setSelected(null);
    setWrongSquare(sq);
    const expected = lineAt(lineIdxRef.current).plies[plyRef.current];
    const mv = expected ? resolvePly(stateRef.current, expected) : null;
    if (modeRef.current !== 'learn') {
      flashMark(sq, false);
      setSession(s => ({ ...s, wrong: s.wrong + 1 }));
    }
    if (modeRef.current === 'learn' && expected) {
      setFeedback({ text: 'Not quite — follow the arrow.', sub: `The move is ${expected.san}`, tone: 'bad' });
      if (mv) setHintArrow({ from: mv.from, to: mv.to, color: HINT_COLOR, width: 2.4 });
    } else if (plyMistakesRef.current >= 3 && expected && mv) {
      // Don't let the trainee get stuck: reveal after three misses.
      hintUsedRef.current = true;
      setHintUsed(true);
      setPieceHint(null);
      setFeedback({ text: `The repertoire move is ${expected.san}.`, sub: expected.note, tone: 'bad' });
      setHintArrow({ from: mv.from, to: mv.to, color: REVEAL_COLOR, width: 2.4 });
    } else if (plyMistakesRef.current === 2 && mv) {
      // Second miss: show which piece moves (Chessable / Chessbook style), not where.
      setPieceHint(mv.from);
      setFeedback({ text: 'Still not it — this piece moves.', sub: `${mistakesRef.current} mistakes · one more miss reveals the move`, tone: 'bad' });
    } else {
      setFeedback({ text: 'Not the repertoire move — try again.', sub: `${mistakesRef.current} mistake${mistakesRef.current > 1 ? 's' : ''}`, tone: 'bad' });
    }
    later(() => setWrongSquare(null), 480);
  }, [lineAt, later, flashMark]);

  /** Try a user move; returns true when it was consumed (right or wrong). */
  const attemptMove = useCallback((from: Position, to: Position): boolean => {
    const st = stateRef.current;
    const expected = lineAt(lineIdxRef.current).plies[plyRef.current];
    if (!expected) return false;
    if (!legalTargets(st, from).some(t => same(t, to))) return false;
    const mv = resolvePly(st, expected);
    if (modeRef.current === 'drill') {
      // Blind Drill judges against every branch the course offers here: at a
      // divergence point (King's Gambit after 2...exf4 — 3.Nf3 or 3.Bc4) both
      // are right, and the run continues on the branch the learner picked.
      const opts = branchOptions(course, st, sansRef.current, plyRef.current);
      const matching = opts.filter(o => same(o.move.from, from) && same(o.move.to, to));
      const hit = matching.find(o => o.idx === lineIdxRef.current) ?? matching[0];
      if (hit) {
        if (hit.idx !== lineIdxRef.current) {
          lineIdxRef.current = hit.idx;
          setLineIdx(hit.idx);
        }
        playUserMove(hit.move);
        return true;
      }
      wrongMove(to);
      return true;
    }
    if (mv && same(mv.from, from) && same(mv.to, to)) { playUserMove(mv); return true; }
    wrongMove(to);
    return true;
  }, [course, lineAt, playUserMove, wrongMove]);

  /** ⌫ Undo — take back to the user's last decision point (pops the
   *  opponent's replies too); the line re-prompts from that position.
   *  In demo mode it pops one ply and the demo resumes from there. */
  const undo = useCallback(() => {
    if (hist.length <= 1) return;
    clearTimers();
    let next = hist.slice(0, -1);
    if (modeRef.current !== 'play') {
      while (next.length > 1 && next[next.length - 1].state.currentTurn !== userColor) {
        next = next.slice(0, -1);
      }
    }
    const last = next[next.length - 1];
    stateRef.current = last.state;
    plyRef.current = next.length - 1;
    sansRef.current = sansRef.current.slice(0, next.length - 1);
    doneRef.current = false;
    setHist(next);
    setViewIdx(null);
    setSelected(null);
    setHintArrow(null);
    setPieceHint(null);
    setAnimPiece(null);
    setMoveMark(null);
    setResultHidden(false);
    setDone(false);
    setLineFailed(false);
    setAutoNext(false);
    if (modeRef.current === 'play') {
      later(() => demoLoop(), 0); // the demo resumes from the rewound position
    } else if (last.state.currentTurn === userColor) {
      const expected = lineAt(lineIdxRef.current).plies[next.length - 1];
      const mv = expected ? resolvePly(last.state, expected) : null;
      if (expected && mv) promptUser(expected, mv);
    } else {
      replyLoop();
    }
  }, [hist, clearTimers, lineAt, promptUser, replyLoop, userColor, demoLoop, later]);

  // Demo mode is watching — no user moves on the board.
  const canInteract = !done && !lineFailed && viewIdx === null && mode !== 'play' && gameState.currentTurn === userColor;

  const onSquareClick = useCallback((pos: Position) => {
    if (introStep > 0) { clearTimers(); setIntroStep(0); demoLoop(); return; } // skip the intro cards
    if (viewIdx !== null) { setViewIdx(null); return; } // reviewing → back to live
    if (doneRef.current || stateRef.current.currentTurn !== userColor) return;
    const piece = stateRef.current.board[pos.row][pos.col];
    if (selected) {
      if (same(pos, selected)) { setSelected(null); return; }
      if (piece && piece.color === userColor) { setSelected(pos); return; }
      if (!attemptMove(selected, pos)) setSelected(null);
      return;
    }
    if (piece && piece.color === userColor) setSelected(pos);
  }, [viewIdx, userColor, selected, attemptMove, introStep, clearTimers, demoLoop]);

  const onDragMove = useCallback((from: Position, to: Position) => {
    if (!canInteract) return;
    if (!attemptMove(from, to)) setSelected(null);
  }, [canInteract, attemptMove]);

  const onHint = useCallback(() => {
    if (doneRef.current) return;
    const expected = lineAt(lineIdxRef.current).plies[plyRef.current];
    if (!expected || stateRef.current.currentTurn !== userColor) return;
    const mv = resolvePly(stateRef.current, expected);
    if (!mv) return;
    setViewIdx(null);
    hintUsedRef.current = true;
    setHintUsed(true);
    // Outside Learn the first press only shows the piece; the second shows the move.
    if (modeRef.current !== 'learn' && !pieceHint && !hintArrow) {
      setPieceHint(mv.from);
      setFeedback({ text: 'Hint: this piece moves.', sub: 'Press Hint again to see the move', tone: 'info' });
      return;
    }
    setPieceHint(null);
    setHintArrow({ from: mv.from, to: mv.to, color: REVEAL_COLOR, width: 2.4 });
    setFeedback({ text: `Hint: ${expected.san}`, sub: expected.note, tone: 'info' });
  }, [lineAt, userColor, pieceHint, hintArrow]);

  /** Play a Common Moves book move (resolves the SAN against the live board). */
  const playBookMove = useCallback((san: string) => {
    if (!canInteract) return;
    const book = resolvePly(stateRef.current, { san });
    if (book) attemptMove(book.from, book.to);
  }, [canInteract, attemptMove]);

  const total = course.lines.length;
  const nextIdx = useCallback(() => {
    if (mode === 'drill') return pickDrillIdx(lineIdx, progress);
    for (let i = 1; i <= total; i++) {
      const idx = (lineIdx + i) % total;
      if (!progress[mode][course.lines[idx].id]) return idx;
    }
    return (lineIdx + 1) % total;
  }, [mode, lineIdx, progress, total, course.lines, pickDrillIdx]);

  // Drill flows straight into the next random line after a clean run.
  const autoAdvancing = done && mode === 'drill' && mistakes === 0 && !hintUsed && autoNext;
  useEffect(() => {
    if (!autoAdvancing) return;
    const t = setTimeout(() => startLine(nextIdx(), 'drill'), AUTO_NEXT_MS);
    return () => clearTimeout(t);
  }, [autoAdvancing, nextIdx, startLine]);

  // ✓/✗ badges fade on their own.
  useEffect(() => {
    if (!moveMark) return;
    const t = setTimeout(() => setMoveMark(m => (m && m.key === moveMark.key ? null : m)), 900);
    return () => clearTimeout(t);
  }, [moveMark]);

  // Enter / Space → next line, R → again (only once the line is finished).
  useEffect(() => {
    if (!done || !active) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.isContentEditable)) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startLine(nextIdx(), mode); }
      else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); startLine(lineIdx, mode); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [done, active, mode, lineIdx, nextIdx, startLine]);

  // U → undo the last ply, anytime during a line.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.isContentEditable)) return;
      if (e.key === 'u' || e.key === 'U') { e.preventDefault(); undo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, undo]);

  // Space / Enter skips the demo intro cards and starts the line right away.
  useEffect(() => {
    if (introStep === 0 || !active) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); clearTimers(); setIntroStep(0); demoLoop(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [introStep, active, clearTimers, demoLoop]);

  const switchMode = (m: TrainerMode) => {
    if (m === 'drill') startLine(pickDrillIdx(-1, progress), 'drill');
    else startLine(lineIdx, m);
  };

  // Repertoire scope applies to this Drill session: redraw from the new pool.
  const changeScope = (s: DrillScope) => {
    if (s === scope) return;
    setScope(s);
    scopeRef.current = s;
    saveDrillScope(course.id, s);
    retryRef.current = [];
    if (modeRef.current === 'drill') startLine(pickDrillIdx(-1, progress), 'drill');
  };

  // ── derived session data ──────────────────────────────────────────────────
  const shown = viewIdx !== null ? hist[viewIdx] : hist[ply];
  const boardState = shown.state;
  const validMoves = canInteract && selected ? legalTargets(gameState, selected) : [];

  const learnDone = countDone(progress, 'learn', course.lines);
  const practiceDone = countDone(progress, 'practice', course.lines);
  const hasAlternates = useMemo(() => course.lines.some(isAlternateLine), [course.lines]);
  const poolLines = useMemo(() => drillPoolLines(course, scope), [course, scope]);
  const poolIds = useMemo(() => new Set(poolLines.map(l => l.id)), [poolLines]);
  const drillDone = countDone(progress, 'drill', poolLines);
  const drillDue = useMemo(
    () => dueIds(course, srs).filter(id => poolIds.has(id)).length,
    [course, srs, poolIds],
  );
  const playDone = countDone(progress, 'play', course.lines);
  const counts: Record<TrainerMode, number> = { learn: learnDone, practice: practiceDone, drill: drillDone, play: playDone };
  const modeTotal = mode === 'drill' ? poolLines.length : total;
  const perfect = mistakes === 0 && !hintUsed;
  const hideLineName = mode === 'drill' && !done;
  const pct = userMovesTotal ? (userMovesDone / userMovesTotal) * 100 : 0;
  const activeIdx = viewIdx ?? ply;

  const movePairs = useMemo(() => {
    const out: Array<{ num: number; w?: { san: string; idx: number }; b?: { san: string; idx: number } }> = [];
    hist.forEach((h, i) => {
      if (i === 0 || !h.san) return;
      const plyNo = i - 1;
      const num = Math.floor(plyNo / 2) + 1;
      if (plyNo % 2 === 0) out.push({ num, w: { san: h.san, idx: i } });
      else if (out.length && out[out.length - 1].num === num) out[out.length - 1].b = { san: h.san, idx: i };
      else out.push({ num, b: { san: h.san, idx: i } });
    });
    return out;
  }, [hist]);

  // Seed moves for the demo intro card: the line's opening moves, move-numbered.
  const seedText = useMemo(() => {
    const out: string[] = [];
    const n = Math.min(6, line.plies.length);
    for (let i = 0; i < n; i += 2) {
      const w = line.plies[i];
      const b = line.plies[i + 1];
      out.push(`${Math.floor(i / 2) + 1}.${w.san}${b ? ' ' + b.san : ''}`);
    }
    return out.join(' ');
  }, [line]);

  return {
    // state
    mode, setMode, lineIdx, scope, progress, srs, hist, viewIdx, setViewIdx, selected, setSelected,
    done, lineFailed, mistakes, hintUsed, feedback, wrongSquare, animPiece, setAnimPiece, hintArrow,
    pieceHint, moveMark, streak, bestStreak, session, resultHidden, setResultHidden, autoNext, setAutoNext, introStep,
    // derived
    ply, gameState, line, shown, boardState, canInteract, validMoves,
    counts, modeTotal, hasAlternates, poolLines, drillDone, drillDue, total,
    perfect, hideLineName, pct, activeIdx, autoAdvancing, nextIdx,
    userMovesDone, userMovesTotal, movePairs, seedText,
    // actions
    startLine, switchMode, changeScope, undo, onHint, onSquareClick, onDragMove, attemptMove, playBookMove,
    clearTimers,
  };
}

export { AUTO_NEXT_MS };