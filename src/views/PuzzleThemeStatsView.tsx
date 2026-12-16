import { useState, useEffect, useRef } from 'react';
import { parseFen, toFen } from '../chess/fen';
import { createInitialState, executeMove, getLegalMoves, getPieceLabel } from '../chess/logic';
import { resolveSan } from '../chess/san';
import type { GameState, PieceColor, PieceType } from '../chess/types';
import { useSettings, BOARD_THEMES } from '../settings/useSettings';
import { pieceSrc } from '../board/pieceSrc';
import type { Puzzle } from './DailyPuzzleView';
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
  const { settings } = useSettings();
  const theme = BOARD_THEMES[settings.boardTheme] ?? BOARD_THEMES.classic;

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
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [locked, setLocked] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const restartToken = useRef(0);
  const outcomeRecorded = useRef(false);
  const [winWidth, setWinWidth] = useState(() => typeof window !== 'undefined' ? window.innerWidth : 1280);

  useEffect(() => {
    const onResize = () => setWinWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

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
  const rows = flipped ? [...state.board].reverse().map((r) => [...r].reverse()) : state.board;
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

  const handleDestClick = (toRow: number, toCol: number) => {
    if (!selectedPos || locked || solved) return;
    const from = selectedPos;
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
    background: 'rgba(255, 255, 255, 0.03)', border: '1px solid #333', borderRadius: 10,
  };
  const thStyle: React.CSSProperties = {
    textAlign: 'left', padding: '8px 12px', fontSize: 12, color: '#888', fontWeight: 600,
    borderBottom: '1px solid #333',
  };
  const tdStyle: React.CSSProperties = { padding: '8px 12px', fontSize: 14, borderBottom: '1px solid #2a2a2a' };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: winWidth < 640 ? '12px 12px 20px' : '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <span style={{
          display: 'inline-block', padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
          background: 'rgba(33, 150, 243, 0.15)', border: '1px solid #2196f3', color: '#90caf9',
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
          <p style={{ color: '#aaa', fontSize: 14, marginTop: 0, marginBottom: 14, textAlign: 'center' }}>{msgs.intro}</p>
          {loadError && <p style={{ color: '#f44336', textAlign: 'center' }}>{loadError}</p>}
          <div style={{ ...cardStyle, padding: 4, marginBottom: 16, overflowX: 'auto' }}>
            {perf.length === 0 ? (
              <p style={{ color: '#888', fontSize: 14, textAlign: 'center', padding: '24px 16px' }}>{msgs.noData}</p>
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
                      <tr key={p.theme} style={isWeak ? { background: 'rgba(244, 67, 54, 0.07)' } : undefined}>
                        <td style={tdStyle}>
                          {p.theme}
                          {isWeak && (
                            <span style={{
                              marginLeft: 8, padding: '1px 7px', borderRadius: 10, fontSize: 11, fontWeight: 600,
                              background: 'rgba(244, 67, 54, 0.18)', border: '1px solid #f44336', color: '#ef9a9a',
                            }}>{msgs.weakTag}</span>
                          )}
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'right', color: '#4caf50' }}>{p.solved}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', color: '#ccc' }}>{p.attempted}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', color: isWeak ? '#ef9a9a' : '#90caf9', fontWeight: 600 }}>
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
            ...cardStyle, color: drawMode === 'weak' ? '#ef9a9a' : '#90caf9',
          }}>
            {drawMode === 'weak'
              ? msgs.reviewingWeak.replace('{themes}', drawWeakThemes.join(', '))
              : msgs.reviewingAll}
          </div>

          {loadError && <p style={{ color: '#f44336', textAlign: 'center' }}>{loadError}</p>}

          {/* Feedback bar */}
          <div aria-live="polite" style={{
            minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
            padding: '8px 20px', borderRadius: 8, marginBottom: 14,
            visibility: feedback ? 'visible' : 'hidden',
            background: feedback === 'correct' ? 'rgba(76, 175, 80, 0.15)' : 'rgba(244, 67, 54, 0.15)',
            border: `1px solid ${feedback === 'correct' ? '#4caf50' : '#f44336'}`,
            color: feedback === 'correct' ? '#4caf50' : '#f44336', fontSize: 15, fontWeight: 500,
          }}>
            {feedbackMsg || '\u00A0'}
          </div>

          {puzzle && (
            <>
              <div style={{ textAlign: 'center', marginBottom: 14 }}>
                <h3 style={{ margin: '0 0 4px', fontSize: winWidth < 640 ? 18 : 22 }}>
                  {puzzle.theme} · {msgs.ratingBadge.replace('{n}', String(puzzle.rating))}
                </h3>
                <p style={{ color: '#888', margin: 0, fontSize: 14 }}>
                  {msgs.findBestMove
                    .replace('{plural}', (puzzle.solution?.length ?? 0) > 1 ? 's' : '')
                    .replace('{description}', puzzle.description)}
                </p>
              </div>

              {solved && (
                <div style={{ textAlign: 'center', padding: 18, borderRadius: 12, background: 'rgba(76, 175, 80, 0.1)', border: '1px solid #4caf50', marginBottom: 16 }}>
                  <div style={{ fontSize: 40, marginBottom: 6 }}>🎉</div>
                  <h3 style={{ margin: '0 0 6px', color: '#4caf50' }}>{msgs.solvedTitle}</h3>
                  <p style={{ margin: '0 0 12px', color: '#ccc', fontSize: 14 }}>
                    {msgs.solutionLabel}: <span style={{ fontFamily: 'monospace', color: '#4caf50' }}>{puzzle.solution.join(' ')}</span>
                  </p>
                  <MotifExplanation theme={puzzle.theme} />
                  <button className="btn btn-primary btn-sm" type="button" onClick={handleNext}>{msgs.nextPuzzle}</button>
                </div>
              )}

              <div style={{ display: 'flex', gap: 20, justifyContent: 'center', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                <div style={{
                  display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gridTemplateRows: 'repeat(8, 1fr)',
                  width: Math.max(220, Math.floor(Math.min(520, winWidth - (winWidth < 640 ? 24 : 40)) / 8) * 8),
                  aspectRatio: '1', border: '2px solid #333', borderRadius: 8, overflow: 'hidden',
                  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45), 0 2px 8px rgba(0, 0, 0, 0.35)',
                }}>
                  {rows.map((row, rowIdx) =>
                    row.map((piece, colIdx) => {
                      const boardRow = flipped ? 7 - rowIdx : rowIdx;
                      const boardCol = flipped ? 7 - colIdx : colIdx;
                      const light = (rowIdx + colIdx) % 2 === 0;
                      const isSelected = selectedPos?.row === boardRow && selectedPos?.col === boardCol;
                      const isLegalHighlight = legalMoves.some((m) => m.row === boardRow && m.col === boardCol);
                      const src = piece ? pieceSrc(settings.pieceSet, piece.color, piece.type as PieceType) : null;
                      return (
                        <span key={`${rowIdx}-${colIdx}`} style={{
                          background: light ? theme.light : theme.dark,
                          cursor: (piece && piece.color === userColor && !locked && !solved) ? 'pointer' : 'default',
                          position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}
                        onClick={() => {
                          if (piece && piece.color === userColor) handleSquareClick(boardRow, boardCol);
                          else if (selectedPos) handleDestClick(boardRow, boardCol);
                        }}>
                          {src ? (
                            <img src={src} alt="" style={{ width: '86%', height: '86%', objectFit: 'contain', pointerEvents: 'none', filter: 'drop-shadow(0 2px 2px rgba(0, 0, 0, 0.35))' }} />
                          ) : piece ? (
                            <span style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', fontSize: 'clamp(18px, 4vw, 44px)', pointerEvents: 'none', textShadow: '0 2px 3px rgba(0, 0, 0, 0.4)' }}>{getPieceLabel(piece)}</span>
                          ) : null}
                          {isLegalHighlight && !piece && (
                            <span style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: '28%', height: '28%', borderRadius: '50%', background: theme.light, opacity: 0.5 }} />
                          )}
                          {isSelected && (
                            <span style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: theme.light, opacity: 0.3 }} />
                          )}
                          {rowIdx === 7 && (
                            <span style={{ position: 'absolute', bottom: 2, right: 4, fontSize: 11, fontWeight: 600, color: light ? theme.dark : theme.light, opacity: 0.9, pointerEvents: 'none' }}>{String.fromCharCode(97 + boardCol)}</span>
                          )}
                          {colIdx === 0 && (
                            <span style={{ position: 'absolute', top: 2, left: 4, fontSize: 11, fontWeight: 600, color: light ? theme.dark : theme.light, opacity: 0.9, pointerEvents: 'none' }}>{8 - boardRow}</span>
                          )}
                        </span>
                      );
                    })
                  )}
                </div>

                <div style={{ width: winWidth < 720 ? '100%' : 220, maxWidth: 280, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ background: '#1a1a2e', borderRadius: 10, padding: 14, border: '1px solid #333' }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                      <span style={{ background: '#2196f3', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: '#fff' }}>{puzzle.rating}</span>
                      <span style={{ background: '#ff9800', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: '#fff' }}>{puzzle.theme}</span>
                      <span style={{ background: '#9c27b0', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: '#fff' }}>{msgs.mateInBadge.replace('{n}', String(puzzle.mateIn))}</span>
                    </div>
                    <p style={{ margin: 0, fontSize: 13, color: '#ccc' }}>
                      {locked && !solved ? msgs.autoMove.replace('{color}', colorName) : msgs.toMove.replace('{color}', colorName)}
                    </p>
                    {!solved && userMoveCount > 0 && (
                      <div style={{ marginTop: 8 }}>
                        <span style={{ fontSize: 11, color: '#888' }}>{msgs.progressLabel}</span>
                        <div style={{ height: 6, background: '#333', borderRadius: 3, overflow: 'hidden', marginTop: 4 }}>
                          <div style={{ height: '100%', width: `${(userSolutions.length / userMoveCount) * 100}%`, background: '#4caf50', borderRadius: 3, transition: 'width 0.3s' }} />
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
            </>
          )}

          <div style={{ textAlign: 'center', marginTop: 16, color: '#666', fontSize: 12 }}>
            {msgs.clickHint}
          </div>
        </>
      )}
    </div>
  );
}