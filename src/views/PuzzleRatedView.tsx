// Rated Puzzles view — a self-contained practice mode: serve puzzles matched to
// the player's personal Elo rating, adjust the rating on each result, and show
// the rating plus its trend over time. It is one file (like the sibling
// DailyPuzzleView / PuzzleStormView / PuzzleThemeTrainerView) because the solve
// flow, rating panel and progression chart share this view's state; the pure
// rating logic lives in puzzles/puzzleRating.ts and persistence in
// puzzles/puzzleRatingState.ts, so the UI file stays presentational.
import { useState, useEffect, useRef } from 'react';
import { parseFen, toFen } from '../chess/fen';
import { createInitialState, executeMove, getLegalMoves, getPieceLabel } from '../chess/logic';
import { resolveSan } from '../chess/san';
import type { GameState, PieceColor, PieceType } from '../chess/types';
import { useSettings, BOARD_THEMES } from '../settings/useSettings';
import { pieceSrc } from '../board/pieceSrc';
import type { Puzzle } from './DailyPuzzleView';
import { selectAdaptivePuzzle, applyResult, DEFAULT_RATING, type PuzzleRatingState } from '../puzzles/puzzleRating';
import { loadPuzzleRating, savePuzzleRating } from '../puzzles/puzzleRatingState';
import { computePuzzleHint, nextHintStage, type HintStage } from '../puzzles/puzzleHints';
import ratedMessages from '../locales/puzzleRated/en.json';
import MotifExplanation from '../components/MotifExplanation';

// The opponent's reply in a multi-move solution plays on this delay, matching
// the daily-puzzle feel. A wrong move ends the puzzle (it counts as failed).
const OPP_MOVE_MS = 550;

interface Props {
  /** Leave the rated mode and return to the daily/practice puzzle view. */
  onExit: () => void;
}

/** Minimal rating-trend line chart (no library). Returns null with <2 points. */
function Sparkline({ values, width, height }: { values: number[]; width: number; height: number }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const step = width / (values.length - 1);
  const path = values
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${(height - ((v - min) / range) * height).toFixed(1)}`)
    .join(' ');
  return (
    <svg width={width} height={height} style={{ display: 'block' }} aria-hidden="true">
      <path d={path} fill="none" stroke="#4caf50" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export default function PuzzleRatedView({ onExit }: Props) {
  const { settings } = useSettings();
  const theme = BOARD_THEMES[settings.boardTheme] ?? BOARD_THEMES.classic;

  const [pool, setPool] = useState<Puzzle[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ratingState, setRatingState] = useState<PuzzleRatingState>(() => loadPuzzleRating());

  // Current puzzle + board (the solve flow).
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [currentFen, setCurrentFen] = useState('');
  const [gameState, setGameState] = useState<GameState>(() => createInitialState());
  const [userSolutions, setUserSolutions] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<'solved' | 'failed' | null>(null);
  const [selectedPos, setSelectedPos] = useState<{ row: number; col: number } | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [locked, setLocked] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [hintStage, setHintStage] = useState<HintStage>('none');
  const [hintUsed, setHintUsed] = useState(false);
  const restartToken = useRef(0);
  const [winWidth, setWinWidth] = useState(() => typeof window !== 'undefined' ? window.innerWidth : 1280);

  useEffect(() => {
    const onResize = () => setWinWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const applyPuzzle = (p: Puzzle) => {
    restartToken.current++;
    setPuzzle(p);
    setCurrentFen(p.fen);
    const st = parseFen(p.fen);
    if (st) setGameState(st);
    setSelectedPos(null);
    setUserSolutions([]);
    setOutcome(null);
    setFeedback(null);
    setFeedbackMsg('');
    setLocked(false);
    setFlipped(false);
    setHintStage('none');
    setHintUsed(false);
  };

  // Load the pool, then draw a first puzzle adapted to the stored rating.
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
        const stored = loadPuzzleRating();
        setRatingState(stored);
        const first = selectAdaptivePuzzle(list, stored.rating);
        if (first) applyPuzzle(first);
      } catch (e) {
        if (alive) setLoadError(e instanceof Error ? e.message : 'Failed to load puzzles');
      }
    })();
    return () => { alive = false; };
  }, []);

  const state = parseFen(currentFen) ?? gameState;
  const rows = flipped ? [...state.board].reverse().map((r) => [...r].reverse()) : state.board;
  const legalMoves = selectedPos
    ? getLegalMoves(state.board, selectedPos, state.enPassantTarget,
      state.whiteCanCastleKingside, state.whiteCanCastleQueenside,
      state.blackCanCastleKingside, state.blackCanCastleQueenside)
    : [];
  const userColor: PieceColor = puzzle?.color ?? 'white';
  const userMoveCount = Math.ceil((puzzle?.solution?.length ?? 0) / 2);
  const colorName = userColor === 'white' ? ratedMessages.white : ratedMessages.black;

  // Staged hint (piece → move → solution) for the current progress.
  const hint = (hintStage === 'piece' || hintStage === 'move') && puzzle
    ? computePuzzleHint(state, puzzle.solution, userSolutions.length)
    : null;
  const onHint = () => { setHintStage((s) => nextHintStage(s)); setHintUsed(true); };

  // Rating trend (delta from the previous point) for the panel and result.
  const hist = ratingState.history;
  const trendDelta = hist.length
    ? hist[hist.length - 1].rating - (hist.length >= 2 ? hist[hist.length - 2].rating : DEFAULT_RATING)
    : 0;
  const deltaStr = `${trendDelta >= 0 ? '+' : ''}${trendDelta}`;
  const deltaColor = trendDelta >= 0 ? '#4caf50' : '#f44336';

  /** Finish the puzzle: fold the result into the rating and persist it. */
  const completePuzzle = (solved: boolean) => {
    if (!puzzle || outcome) return;
    const next = applyResult(ratingState, puzzle.rating, solved, hintUsed);
    setRatingState(next);
    savePuzzleRating(next);
    setOutcome(solved ? 'solved' : 'failed');
    setLocked(true);
    setFeedback(null);
    setFeedbackMsg('');
    setSelectedPos(null);
  };

  const handleNewPuzzle = () => {
    const next = selectAdaptivePuzzle(pool, ratingState.rating, puzzle?.id);
    if (next) applyPuzzle(next);
  };

  const handleSquareClick = (row: number, col: number) => {
    if (outcome || locked) return;
    const piece = state.board[row][col];
    if (!piece || piece.color !== userColor) return;
    setSelectedPos({ row, col });
  };

  const handleDestClick = (toRow: number, toCol: number) => {
    if (!selectedPos || locked || outcome) return;
    const from = selectedPos;
    const legal = getLegalMoves(state.board, from, state.enPassantTarget,
      state.whiteCanCastleKingside, state.whiteCanCastleQueenside,
      state.blackCanCastleKingside, state.blackCanCastleQueenside);
    if (!legal.some((m) => m.row === toRow && m.col === toCol)) { setSelectedPos(null); return; }

    const moveFrom = `${String.fromCharCode(97 + from.col)}${8 - from.row}`;
    const moveTo = `${String.fromCharCode(97 + toCol)}${8 - toRow}`;

    // The user plays the even-index solution moves (their color moves first).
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
      // A wrong move fails the puzzle: the rating drops and the solution shows.
      completePuzzle(false);
      return;
    }

    const newState = executeMove(state, from, { row: toRow, col: toCol });
    const newUserSolutions = [...userSolutions, `${moveFrom}${moveTo}`];
    setUserSolutions(newUserSolutions);
    setGameState(newState);
    setCurrentFen(toFen(newState));
    setSelectedPos(null);

    if (newUserSolutions.length >= userMoveCount) {
      completePuzzle(true); // solved — the rating rises
      return;
    }

    // The opponent's next move (odd index) plays automatically.
    setFeedback('correct');
    setFeedbackMsg(ratedMessages.correct);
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

  const panelStyle: React.CSSProperties = {
    background: 'rgba(255, 255, 255, 0.03)', border: '1px solid #333', borderRadius: 10,
    padding: '12px 16px', marginBottom: 14,
  };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: winWidth < 640 ? '12px 12px 20px' : '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <span style={{
          display: 'inline-block', padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
          background: 'rgba(33, 150, 243, 0.15)', border: '1px solid #2196f3', color: '#64b5f6',
        }}>
          📈 {ratedMessages.badge}
        </span>
        <button className="btn btn-sm" type="button" onClick={onExit}>{ratedMessages.back}</button>
      </div>

      {loadError && <p style={{ color: '#f44336', textAlign: 'center' }}>{loadError}</p>}

      {puzzle && (
        <>
          {/* Rating panel: current rating, last delta, solved/attempted, trend */}
          <div style={{ ...panelStyle, display: 'flex', gap: 16, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 11, color: '#888' }}>{ratedMessages.yourRating}</div>
              <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.1 }}>
                {ratingState.rating}
                {hist.length > 0 && trendDelta !== 0 && (
                  <span style={{ color: deltaColor, fontSize: 16, marginLeft: 8 }}>{deltaStr}</span>
                )}
              </div>
            </div>
            <div style={{ fontSize: 13, color: '#aaa', textAlign: 'center' }}>
              <div>{ratedMessages.solvedLabel}: <b style={{ color: '#4caf50' }}>{ratingState.solvedCount}</b></div>
              <div>{ratedMessages.attemptedLabel}: {ratingState.attemptedCount}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, color: '#888', marginBottom: 2 }}>{ratedMessages.trendLabel}</div>
              {hist.length >= 2
                ? <Sparkline values={hist.map((h) => h.rating)} width={120} height={34} />
                : <span style={{ fontSize: 11, color: '#666' }}>{ratedMessages.noTrend}</span>}
            </div>
          </div>

          {/* Puzzle header */}
          <div style={{ textAlign: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: '0 0 4px', fontSize: winWidth < 640 ? 18 : 22 }}>
              {puzzle.theme} · {ratedMessages.mateInBadge.replace('{n}', String(puzzle.mateIn))}
            </h3>
            <p style={{ color: '#888', margin: 0, fontSize: 14 }}>
              {ratedMessages.findBestMove
                .replace('{plural}', (puzzle.solution?.length ?? 0) > 1 ? 's' : '')
                .replace('{description}', puzzle.description)}
            </p>
          </div>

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

          {hintStage !== 'none' && puzzle && (
            <div style={{ textAlign: 'center', padding: '8px 16px', borderRadius: 8, marginBottom: 14, background: 'rgba(255, 213, 79, 0.12)', border: '1px solid #c9a227', color: '#e0c04f', fontSize: 14 }}>
              {hintStage === 'move' && hint
                ? ratedMessages.hintMove.replace('{san}', hint.san)
                : hintStage === 'solution'
                  ? ratedMessages.hintSolution.replace('{moves}', puzzle.solution.join(' '))
                  : ratedMessages.hintPiece}
            </div>
          )}

          {/* Result panel */}
          {outcome && (
            <div style={{
              textAlign: 'center', padding: 18, borderRadius: 12, marginBottom: 16,
              background: outcome === 'solved' ? 'rgba(76, 175, 80, 0.1)' : 'rgba(255, 152, 0, 0.1)',
              border: `1px solid ${outcome === 'solved' ? '#4caf50' : '#ff9800'}`,
            }}>
              <div style={{ fontSize: 40, marginBottom: 6 }}>{outcome === 'solved' ? '🎉' : '💡'}</div>
              <h3 style={{ margin: '0 0 6px', color: outcome === 'solved' ? '#4caf50' : '#ff9800' }}>
                {outcome === 'solved' ? ratedMessages.solvedTitle : ratedMessages.failedTitle}
              </h3>
              {hist.length > 0 && (
                <p style={{ margin: '0 0 10px', fontSize: 16, fontWeight: 600, color: deltaColor }}>
                  {ratedMessages.ratingChange.replace('{delta}', deltaStr)}
                </p>
              )}
              {outcome === 'solved' && hintUsed && (
                <p style={{ margin: '0 0 10px', fontSize: 13, color: '#ff9800' }}>{ratedMessages.solvedWithHint}</p>
              )}
              <p style={{ margin: '0 0 12px', color: '#ccc', fontSize: 14 }}>
                {ratedMessages.solutionLabel}: <span style={{ fontFamily: 'monospace', color: '#4caf50' }}>{puzzle.solution.join(' ')}</span>
              </p>
              <MotifExplanation theme={puzzle.theme} />
              <button className="btn btn-primary btn-sm" type="button" onClick={handleNewPuzzle}>{ratedMessages.nextPuzzle}</button>
            </div>
          )}

          {/* Board + sidebar */}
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
                  const isHintFrom = hint != null && boardRow === hint.from.row && boardCol === hint.from.col;
                  const isHintTo = hint != null && hintStage === 'move' && boardRow === hint.to.row && boardCol === hint.to.col;
                  const src = piece ? pieceSrc(settings.pieceSet, piece.color, piece.type as PieceType) : null;
                  return (
                    <span key={`${rowIdx}-${colIdx}`} style={{
                      background: light ? theme.light : theme.dark,
                      cursor: (piece && piece.color === userColor && !locked && !outcome) ? 'pointer' : 'default',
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
                      {isHintFrom && (
                        <span style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: '#ffd54f', opacity: 0.5, pointerEvents: 'none' }} />
                      )}
                      {isHintTo && (
                        <span style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: '#ffd54f', opacity: 0.3, pointerEvents: 'none' }} />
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
                </div>
                <p style={{ margin: 0, fontSize: 13, color: '#ccc' }}>
                  {locked && !outcome ? ratedMessages.autoMove.replace('{color}', colorName) : ratedMessages.toMove.replace('{color}', colorName)}
                </p>
                <p style={{ margin: '6px 0 0', fontSize: 13, color: '#888' }}>{puzzle.description}</p>
              </div>
              <button className="btn btn-primary btn-sm" type="button" onClick={handleNewPuzzle}>{ratedMessages.nextPuzzle}</button>
              {!outcome && (
                <>
                  <button className="btn btn-sm" type="button" onClick={onHint}>💡 {ratedMessages.hint}</button>
                  <button className="btn btn-sm" type="button" onClick={() => setFlipped((f) => !f)}>{ratedMessages.flip}</button>
                </>
              )}
            </div>
          </div>
        </>
      )}

      {!puzzle && !loadError && (
        <div style={{ textAlign: 'center', padding: 40, color: '#888' }}>{ratedMessages.loading}</div>
      )}

      <div style={{ textAlign: 'center', marginTop: 16, color: '#666', fontSize: 12 }}>
        {ratedMessages.clickHint}
      </div>
    </div>
  );
}