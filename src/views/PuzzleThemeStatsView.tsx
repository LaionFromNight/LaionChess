import { useState, useEffect, useRef } from 'react';
import { parseFen, toFen } from '../chess/fen';
import { createInitialState, executeMove, findKing, getLegalMoves } from '../chess/logic';
import { resolveSan } from '../chess/san';
import type { GameState, PieceColor, Position } from '../chess/types';
import { useSettings } from '../settings/useSettings';
import { playForMove } from '../sound/soundEngine';
import Board from '../components/Board';
import { useFitBoardSize } from '../board/useBoardLayout';
import { lengthLabel } from '../puzzles/solutionLength';
import type { Puzzle } from '../puzzles/types';
import type { ThemeStatsMap } from '../puzzles/themeStats';
import { recordResult, performanceByTheme, weakestThemes } from '../puzzles/themeStats';
import { loadThemeStats, saveThemeStats } from '../puzzles/themeStatsState';
import { selectReviewPuzzle } from '../puzzles/themeReview';
import msgs from '../locales/puzzleThemeStats/en.json';
import MotifExplanation from '../components/MotifExplanation';

// Per-theme puzzle performance + a spaced-repetition review that targets the
// player's weakest themes. The review records each outcome (solved or skipped)
// back into the per-theme stats, closing the improvement loop. Like the themed
// trainer, this view records no daily result and no achievement, so the Daily
// Puzzle state is left untouched. Pure logic lives in ../puzzles/themeStats,
// themeStatsState and themeReview; this file is UI only.
const OPP_MOVE_MS = 550;

interface Props {
  /** Leave the stats/review view and return to the daily/practice puzzle view. */
  onExit: () => void;
}

export default function PuzzleThemeStatsView({ onExit }: Props) {
  const { settings, setSetting } = useSettings();
  const { ref: fitRef, size: boardSize } = useFitBoardSize(settings.boardMax, { reserveHeight: 260 });

  // ── per-theme stats (localStorage) + view mode ───────────────────────────────
  const [stats, setStats] = useState<ThemeStatsMap>(() => loadThemeStats());
  const [reviewing, setReviewing] = useState(false);

  // ── puzzle pool + review solve flow ──────────────────────────────────────────
  const [pool, setPool] = useState<Puzzle[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [drawMode, setDrawMode] = useState<'weak' | 'all'>('all');
  const [drawWeakThemes, setDrawWeakThemes] = useState<string[]>([]);
  const [currentFen, setCurrentFen] = useState('');
  const [gameState, setGameState] = useState<GameState>(() => createInitialState());
  const [userSolutions, setUserSolutions] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  const [selectedPos, setSelectedPos] = useState<{ row: number; col: number } | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Position; to: Position } | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [locked, setLocked] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const restartToken = useRef(0);
  const outcomeRecorded = useRef(false);
  // Persist one review outcome to the per-theme stats.
  const record = (themeName: string, didSolve: boolean) => {
    setStats((prev) => {
      const next = recordResult(prev, themeName, didSolve);
      saveThemeStats(next);
      return next;
    });
  };

  const applyPuzzle = (p: Puzzle) => {
    restartToken.current++;
    outcomeRecorded.current = false;
    setPuzzle(p);
    setCurrentFen(p.fen);
    const st = parseFen(p.fen);
    if (st) setGameState(st);
    setSelectedPos(null);
    setUserSolutions([]);
    setLastMove(null);
    setSolved(false);
    setFeedback(null);
    setFeedbackMsg('');
    setLocked(false);
    setFlipped(false);
  };

  // Draw the next review puzzle from the live stats (weakest themes first).
  const drawReview = (excludeId?: string) => {
    const draw = selectReviewPuzzle(pool, stats, excludeId);
    if (draw.puzzle) {
      setDrawMode(draw.mode);
      setDrawWeakThemes(draw.weakThemes);
      applyPuzzle(draw.puzzle as Puzzle);
    }
  };

  // Load the pool once.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch('courses/puzzles.json');
        if (!res.ok) throw new Error('No puzzles available. Check public/courses/puzzles.json');
        const raw = await res.json();
        const list: Puzzle[] = (raw as any[]).map((p) => ({
          ...p, color: p.fen.split(' ')[1] === 'w' ? 'white' : 'black',
        }));
        if (!list.length) throw new Error('No puzzles available.');
        if (!alive) return;
        setPool(list);
      } catch (e) {
        if (alive) setLoadError(e instanceof Error ? e.message : 'Failed to load puzzles');
      }
    })();
    return () => { alive = false; };
  }, []);

  // Enter review: draw a first puzzle once the pool is ready.
  useEffect(() => {
    if (reviewing && pool.length && !puzzle) drawReview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewing, pool]);

  const state = parseFen(currentFen) ?? gameState;
  const legalMoves = selectedPos
    ? getLegalMoves(state.board, selectedPos, state.enPassantTarget,
      state.whiteCanCastleKingside, state.whiteCanCastleQueenside,
      state.blackCanCastleKingside, state.blackCanCastleQueenside)
    : [];
  const userColor: PieceColor = puzzle?.color ?? 'white';
  const userMoveCount = Math.ceil((puzzle?.solution?.length ?? 0) / 2);
  const colorName = userColor === 'white' ? msgs.white : msgs.black;

  const handleSquareClick = (row: number, col: number) => {
    if (solved || locked) return;
    const piece = state.board[row][col];
    if (!piece || piece.color !== userColor) return;
    setSelectedPos({ row, col });
  };

  // Board-level wiring: click selects a piece of the user's colour and moves it
  // to a legal destination; drag drops a piece onto a destination and runs the
  // same solution validation as clicks.
  const handleBoardClick = (pos: Position) => {
    const piece = state.board[pos.row][pos.col];
    if (piece && piece.color === userColor) handleSquareClick(pos.row, pos.col);
    else if (selectedPos) handleDestClick(pos.row, pos.col);
  };

  const canDragPiece = (pos: Position) =>
    !solved && !locked && state.board[pos.row][pos.col]?.color === userColor;

  const handleDestClick = (toRow: number, toCol: number, fromPos?: Position) => {
    if (locked || solved) return;
    const from = fromPos ?? selectedPos;
    if (!from) return;
    const legal = getLegalMoves(state.board, from, state.enPassantTarget,
      state.whiteCanCastleKingside, state.whiteCanCastleQueenside,
      state.blackCanCastleKingside, state.blackCanCastleQueenside);
    if (!legal.some((m) => m.row === toRow && m.col === toCol)) { setSelectedPos(null); return; }

    const moveFrom = `${String.fromCharCode(97 + from.col)}${8 - from.row}`;
    const moveTo = `${String.fromCharCode(97 + toCol)}${8 - toRow}`;

    const expectedIdx = userSolutions.length * 2;
    const expectedSan = puzzle?.solution?.[expectedIdx];
    let correct = false;
    if (expectedSan) {
      const resolved = resolveSan(state, expectedSan);
      if (resolved) {
        correct = resolved.from.row === from.row && resolved.from.col === from.col
          && resolved.to.row === toRow && resolved.to.col === toCol;
      } else {
        const coordMatch = expectedSan.trim().toLowerCase().match(/[a-h][1-8]/);
        correct = !!coordMatch && moveTo.toLowerCase() === coordMatch[0].toLowerCase();
      }
    }

    if (!correct) {
      setFeedback('wrong');
      setFeedbackMsg(msgs.wrong);
      const token = restartToken.current;
      setTimeout(() => { if (restartToken.current === token) { setFeedback(null); setFeedbackMsg(''); } }, 1500);
      setSelectedPos(null);
      return;
    }

    const newState = executeMove(state, from, { row: toRow, col: toCol });
    playForMove(state, newState, from, { row: toRow, col: toCol });
    setLastMove({ from, to: { row: toRow, col: toCol } });
    const newUserSolutions = [...userSolutions, `${moveFrom}${moveTo}`];
    setUserSolutions(newUserSolutions);
    setGameState(newState);
    setCurrentFen(toFen(newState));
    setSelectedPos(null);

    if (newUserSolutions.length >= userMoveCount) {
      // Solved: record the outcome once, then reveal the solution.
      if (!outcomeRecorded.current && puzzle) {
        record(puzzle.theme, true);
        outcomeRecorded.current = true;
      }
      setSolved(true);
      setFeedback(null);
      setFeedbackMsg('');
      setLocked(true);
      return;
    }

    setFeedback('correct');
    setFeedbackMsg(msgs.correct);
    const oppIdx = newUserSolutions.length * 2 - 1;
    const oppSan = puzzle?.solution?.[oppIdx];
    if (oppSan && oppIdx < (puzzle?.solution?.length ?? 0)) {
      setLocked(true);
      const token = restartToken.current;
      setTimeout(() => {
        if (restartToken.current !== token) return;
        const resolved = resolveSan(newState, oppSan);
        if (resolved) {
          const oppState = executeMove(newState, resolved.from, resolved.to, resolved.promotionPiece);
          playForMove(newState, oppState, resolved.from, resolved.to);
          setLastMove({ from: resolved.from, to: resolved.to });
          setGameState(oppState);
          setCurrentFen(toFen(oppState));
        }
        setFeedback(null);
        setFeedbackMsg('');
        setLocked(false);
      }, OPP_MOVE_MS);
    } else {
      const token = restartToken.current;
      setTimeout(() => { if (restartToken.current === token) { setFeedback(null); setFeedbackMsg(''); } }, 800);
    }
  };

  // Next/skip: an unsolved puzzle moved away from counts as a failed attempt.
  const handleNext = () => {
    if (!solved && !outcomeRecorded.current && puzzle) record(puzzle.theme, false);
    drawReview(puzzle?.id);
  };

  const perf = performanceByTheme(stats);
  const weak = weakestThemes(stats);

  const cardStyle: React.CSSProperties = {
    background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 10,
  };
  const thStyle: React.CSSProperties = {
    textAlign: 'left', padding: '8px 12px', fontSize: 12, color: 'var(--text-faint)', fontWeight: 600,
    borderBottom: '1px solid var(--line)',
  };
  const tdStyle: React.CSSProperties = { padding: '8px 12px', fontSize: 14, borderBottom: '1px solid var(--line)' };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '0 0 20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <span style={{
          display: 'inline-block', padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
          background: 'var(--accent-soft)', border: '1px solid var(--accent)', color: 'var(--accent)',
        }}>
          {reviewing ? `🔁 ${msgs.reviewBadge}` : `📊 ${msgs.badge}`}
        </span>
        <button className="btn btn-sm" type="button"
          onClick={reviewing ? () => setReviewing(false) : onExit}>
          {reviewing ? msgs.backToStats : msgs.back}
        </button>
      </div>

      {!reviewing && (
        <>
          <p style={{ color: 'var(--text-dim)', fontSize: 14, marginTop: 0, marginBottom: 14, textAlign: 'center' }}>{msgs.intro}</p>
          {loadError && <p style={{ color: 'var(--bad)', textAlign: 'center' }}>{loadError}</p>}
          <div style={{ ...cardStyle, padding: 4, marginBottom: 16, overflowX: 'auto' }}>
            {perf.length === 0 ? (
              <p style={{ color: 'var(--text-faint)', fontSize: 14, textAlign: 'center', padding: '24px 16px' }}>{msgs.noData}</p>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={thStyle}>{msgs.colTheme}</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>{msgs.colSolved}</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>{msgs.colAttempted}</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>{msgs.colRate}</th>
                  </tr>
                </thead>
                <tbody>
                  {perf.map((p) => {
                    const isWeak = weak.includes(p.theme);
                    return (
                      <tr key={p.theme} style={isWeak ? { background: 'rgba(232, 106, 106, 0.08)' } : undefined}>
                        <td style={tdStyle}>
                          {p.theme}
                          {isWeak && (
                            <span style={{
                              marginLeft: 8, padding: '1px 7px', borderRadius: 10, fontSize: 11, fontWeight: 600,
                              background: 'var(--bad-soft)', border: '1px solid var(--bad)', color: 'var(--bad)',
                            }}>{msgs.weakTag}</span>
                          )}
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'right', color: 'var(--ok)' }}>{p.solved}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', color: 'var(--text-dim)' }}>{p.attempted}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', color: isWeak ? 'var(--bad)' : 'var(--accent)', fontWeight: 600 }}>
                          {Math.round(p.rate * 100)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          <div style={{ textAlign: 'center' }}>
            <button className="btn btn-primary" type="button" disabled={!pool.length}
              onClick={() => setReviewing(true)}>
              {msgs.startReview}
            </button>
          </div>
        </>
      )}

      {reviewing && (
        <>
          <div aria-live="polite" style={{
            textAlign: 'center', fontSize: 13, marginBottom: 12, padding: '6px 14px', borderRadius: 8,
            ...cardStyle, color: drawMode === 'weak' ? 'var(--bad)' : 'var(--accent)',
          }}>
            {drawMode === 'weak'
              ? msgs.reviewingWeak.replace('{themes}', drawWeakThemes.join(', '))
              : msgs.reviewingAll}
          </div>

          {loadError && <p style={{ color: 'var(--bad)', textAlign: 'center' }}>{loadError}</p>}

          {/* Feedback bar */}
          <div aria-live="polite" style={{
            minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
            padding: '8px 20px', borderRadius: 8, marginBottom: 14,
            visibility: feedback ? 'visible' : 'hidden',
            background: feedback === 'correct' ? 'var(--ok-soft)' : 'var(--bad-soft)',
            border: `1px solid ${feedback === 'correct' ? 'var(--ok)' : 'var(--bad)'}`,
            color: feedback === 'correct' ? 'var(--ok)' : 'var(--bad)', fontSize: 15, fontWeight: 500,
          }}>
            {feedbackMsg || '\u00A0'}
          </div>

          {puzzle && (
            <div className="board-page">
            <div className="board-main" ref={fitRef}>
              <div style={{ textAlign: 'center', marginBottom: 14 }}>
                <h3 style={{ margin: '0 0 4px', fontSize: 'clamp(18px, 3vw, 22px)' }}>
                  {puzzle.theme} · {msgs.ratingBadge.replace('{n}', String(puzzle.rating))}
                </h3>
                <p style={{ color: 'var(--text-faint)', margin: 0, fontSize: 14 }}>
                  {msgs.findBestMove
                    .replace('{plural}', (puzzle.solution?.length ?? 0) > 1 ? 's' : '')
                    .replace('{description}', puzzle.description)}
                </p>
              </div>

              {solved && (
                <div style={{ textAlign: 'center', padding: 18, borderRadius: 12, background: 'var(--ok-soft)', border: '1px solid var(--ok)', marginBottom: 16 }}>
                  <div style={{ fontSize: 40, marginBottom: 6 }}>🎉</div>
                  <h3 style={{ margin: '0 0 6px', color: 'var(--ok)' }}>{msgs.solvedTitle}</h3>
                  <p style={{ margin: '0 0 12px', color: 'var(--text-dim)', fontSize: 14 }}>
                    {msgs.solutionLabel}: <span style={{ fontFamily: 'monospace', color: 'var(--ok)' }}>{puzzle.solution.join(' ')}</span>
                  </p>
                  <MotifExplanation theme={puzzle.theme} />
                  <button className="btn btn-primary btn-sm" type="button" onClick={handleNext}>{msgs.nextPuzzle}</button>
                </div>
              )}

              <div className="board-stage">
                <Board
                  board={state.board}
                  selectedPos={selectedPos}
                  validMoves={legalMoves}
                  lastMove={lastMove}
                  checkSquare={state.isCheck ? findKing(state.board, state.currentTurn) : null}
                  isCheckmate={state.isCheckmate}
                  currentTurn={state.currentTurn}
                  onSquareClick={handleBoardClick}
                  onMove={(from, to) => handleDestClick(to.row, to.col, from)}
                  canDrag={canDragPiece}
                  boardSize={boardSize}
                  onResize={n => setSetting('boardMax', n)}
                  flipped={flipped}
                />
              </div>
            </div>

            <div className="panel">
                  <div style={{ background: 'var(--surface-2)', borderRadius: 10, padding: 14, border: '1px solid var(--line)' }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                      <span style={{ background: 'var(--accent)', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: '#fff' }}>{puzzle.rating}</span>
                      <span style={{ background: 'var(--warn)', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: '#fff' }}>{puzzle.theme}</span>
                      <span style={{ background: 'var(--magenta)', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: '#fff' }}>{lengthLabel(puzzle, msgs)}</span>
                    </div>
                    <p style={{ margin: 0, fontSize: 13, color: 'var(--text-dim)' }}>
                      {locked && !solved ? msgs.autoMove.replace('{color}', colorName) : msgs.toMove.replace('{color}', colorName)}
                    </p>
                    {!solved && userMoveCount > 0 && (
                      <div style={{ marginTop: 8 }}>
                        <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{msgs.progressLabel}</span>
                        <div style={{ height: 6, background: 'var(--surface-3)', borderRadius: 3, overflow: 'hidden', marginTop: 4 }}>
                          <div style={{ height: '100%', width: `${(userSolutions.length / userMoveCount) * 100}%`, background: 'var(--ok)', borderRadius: 3, transition: 'width 0.3s' }} />
                        </div>
                      </div>
                    )}
                  </div>
                  <button className="btn btn-sm" type="button" onClick={handleNext}>
                    {solved ? msgs.nextPuzzle : msgs.skipPuzzle}
                  </button>
                  {!solved && (
                    <button className="btn btn-sm" type="button" onClick={() => setFlipped((f) => !f)}>{msgs.flip}</button>
                  )}
              </div>
            </div>
          )}

          <div style={{ textAlign: 'center', marginTop: 16, color: 'var(--text-faint)', fontSize: 12 }}>
            {msgs.clickHint}
          </div>
        </>
      )}
    </div>
  );
}