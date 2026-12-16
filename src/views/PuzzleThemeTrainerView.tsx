import { useState, useEffect, useRef } from 'react';
import { parseFen, toFen } from '../chess/fen';
import { createInitialState, executeMove, getLegalMoves, getPieceLabel } from '../chess/logic';
import { resolveSan } from '../chess/san';
import type { GameState, PieceColor, PieceType } from '../chess/types';
import { useSettings, BOARD_THEMES } from '../settings/useSettings';
import { pieceSrc } from '../board/pieceSrc';
import type { Puzzle } from './DailyPuzzleView';
import {
  filterPuzzles, deriveThemes, deriveMateIns, deriveRatingBounds, drawPuzzle, NO_FILTER,
  type PuzzleFilter,
} from '../puzzles/puzzleFilters';
import trainerMessages from '../locales/puzzleTrainer/en.json';
import MotifExplanation from '../components/MotifExplanation';

// The opponent's reply in a multi-move solution plays on this delay, matching
// the daily-puzzle feel. This view is pure practice: it records no daily result
// and no achievement, so the Daily Puzzle state is left untouched.
const OPP_MOVE_MS = 550;

interface Props {
  /** Leave the trainer and return to the daily/practice puzzle view. */
  onExit: () => void;
}

export default function PuzzleThemeTrainerView({ onExit }: Props) {
  const { settings } = useSettings();
  const theme = BOARD_THEMES[settings.boardTheme] ?? BOARD_THEMES.classic;

  const [pool, setPool] = useState<Puzzle[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<PuzzleFilter>(NO_FILTER);

  // Current puzzle + board (the solve flow).
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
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
    setSolved(false);
    setFeedback(null);
    setFeedbackMsg('');
    setLocked(false);
    setFlipped(false);
  };

  // Load the pool once, then draw a first puzzle (no filter) so the view is never empty.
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
        const first = drawPuzzle(list, NO_FILTER);
        if (first) applyPuzzle(first);
      } catch (e) {
        if (alive) setLoadError(e instanceof Error ? e.message : 'Failed to load puzzles');
      }
    })();
    return () => { alive = false; };
  }, []);

  // Filter options and the match count are derived from the data.
  const themes = deriveThemes(pool);
  const mateIns = deriveMateIns(pool);
  const ratingBounds = deriveRatingBounds(pool);
  const matches = filterPuzzles(pool, filter);

  const state = parseFen(currentFen) ?? gameState;
  const rows = flipped ? [...state.board].reverse().map((r) => [...r].reverse()) : state.board;
  const legalMoves = selectedPos
    ? getLegalMoves(state.board, selectedPos, state.enPassantTarget,
      state.whiteCanCastleKingside, state.whiteCanCastleQueenside,
      state.blackCanCastleKingside, state.blackCanCastleQueenside)
    : [];
  const userColor: PieceColor = puzzle?.color ?? 'white';
  const userMoveCount = Math.ceil((puzzle?.solution?.length ?? 0) / 2);
  const colorName = userColor === 'white' ? trainerMessages.white : trainerMessages.black;

  const updateFilter = (patch: Partial<PuzzleFilter>, redraw: boolean) => {
    const next = { ...filter, ...patch };
    setFilter(next);
    if (redraw) {
      const drawn = drawPuzzle(pool, next);
      if (drawn) applyPuzzle(drawn);
    }
  };

  const handleNewPuzzle = () => {
    const drawn = drawPuzzle(pool, filter, puzzle?.id);
    if (drawn) applyPuzzle(drawn);
  };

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
      setFeedback('wrong');
      setFeedbackMsg(trainerMessages.wrong);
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
      // Solved: reveal the solution; the panel offers the next puzzle.
      setSolved(true);
      setFeedback(null);
      setFeedbackMsg('');
      setLocked(true);
      return;
    }

    // The opponent's next move (odd index) plays automatically.
    setFeedback('correct');
    setFeedbackMsg(trainerMessages.correct);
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

  const handleRestart = () => { if (puzzle) applyPuzzle(puzzle); };

  const inputStyle: React.CSSProperties = {
    background: '#12122a', color: '#fff', border: '1px solid #444', borderRadius: 6,
    padding: '4px 6px', fontSize: 13, width: 78,
  };
  const selectStyle: React.CSSProperties = {
    ...inputStyle, width: 'auto', maxWidth: 160,
  };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: winWidth < 640 ? '12px 12px 20px' : '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <span style={{
          display: 'inline-block', padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
          background: 'rgba(156, 39, 176, 0.15)', border: '1px solid #9c27b0', color: '#ce93d8',
        }}>
          🎯 {trainerMessages.badge}
        </span>
        <button className="btn btn-sm" type="button" onClick={onExit}>{trainerMessages.back}</button>
      </div>

      {/* Filter bar */}
      <div style={{
        display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'center',
        background: 'rgba(255, 255, 255, 0.03)', border: '1px solid #333', borderRadius: 10,
        padding: '12px 16px', marginBottom: 14,
      }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#aaa' }}>
          {trainerMessages.themeLabel}
          <select style={selectStyle} value={filter.theme ?? ''}
            onChange={(e) => updateFilter({ theme: e.target.value || null }, true)}>
            <option value="">{trainerMessages.anyTheme}</option>
            {themes.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#aaa' }}>
          {trainerMessages.mateInLabel}
          <select style={selectStyle} value={filter.mateIn ?? ''}
            onChange={(e) => updateFilter({ mateIn: e.target.value ? Number(e.target.value) : null }, true)}>
            <option value="">{trainerMessages.anyMateIn}</option>
            {mateIns.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#aaa' }}>
          {trainerMessages.ratingLabel} · {trainerMessages.minRating}
          <input style={inputStyle} type="number" placeholder={String(ratingBounds.min)}
            value={filter.minRating ?? ''} min={ratingBounds.min} max={ratingBounds.max}
            onChange={(e) => updateFilter({ minRating: e.target.value ? Number(e.target.value) : null }, false)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#aaa' }}>
          {trainerMessages.ratingLabel} · {trainerMessages.maxRating}
          <input style={inputStyle} type="number" placeholder={String(ratingBounds.max)}
            value={filter.maxRating ?? ''} min={ratingBounds.min} max={ratingBounds.max}
            onChange={(e) => updateFilter({ maxRating: e.target.value ? Number(e.target.value) : null }, false)} />
        </label>
        <span style={{ fontSize: 13, color: matches.length ? '#4caf50' : '#ff9800', paddingBottom: 6 }}>
          {matches.length ? trainerMessages.matchCount.replace('{n}', String(matches.length)) : trainerMessages.noMatch}
        </span>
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
              {puzzle.theme} · {trainerMessages.ratingBadge.replace('{n}', String(puzzle.rating))}
            </h3>
            <p style={{ color: '#888', margin: 0, fontSize: 14 }}>
              {trainerMessages.findBestMove
                .replace('{plural}', (puzzle.solution?.length ?? 0) > 1 ? 's' : '')
                .replace('{description}', puzzle.description)}
            </p>
          </div>

          {solved && (
            <div style={{ textAlign: 'center', padding: 18, borderRadius: 12, background: 'rgba(76, 175, 80, 0.1)', border: '1px solid #4caf50', marginBottom: 16 }}>
              <div style={{ fontSize: 40, marginBottom: 6 }}>🎉</div>
              <h3 style={{ margin: '0 0 6px', color: '#4caf50' }}>{trainerMessages.solvedTitle}</h3>
              <p style={{ margin: '0 0 12px', color: '#ccc', fontSize: 14 }}>
                {trainerMessages.solutionLabel}: <span style={{ fontFamily: 'monospace', color: '#4caf50' }}>{puzzle.solution.join(' ')}</span>
              </p>
              <MotifExplanation theme={puzzle.theme} />
              <button className="btn btn-primary btn-sm" type="button" onClick={handleNewPuzzle}>{trainerMessages.newPuzzle}</button>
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
                  <span style={{ background: '#9c27b0', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: '#fff' }}>{trainerMessages.mateInBadge.replace('{n}', String(puzzle.mateIn))}</span>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: '#ccc' }}>
                  {locked && !solved ? trainerMessages.autoMove.replace('{color}', colorName) : trainerMessages.toMove.replace('{color}', colorName)}
                </p>
                {!solved && userMoveCount > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <span style={{ fontSize: 11, color: '#888' }}>{trainerMessages.progressLabel}</span>
                    <div style={{ height: 6, background: '#333', borderRadius: 3, overflow: 'hidden', marginTop: 4 }}>
                      <div style={{ height: '100%', width: `${(userSolutions.length / userMoveCount) * 100}%`, background: '#4caf50', borderRadius: 3, transition: 'width 0.3s' }} />
                    </div>
                  </div>
                )}
              </div>
              <button className="btn btn-primary btn-sm" type="button" onClick={handleNewPuzzle} disabled={!matches.length}>{trainerMessages.newPuzzle}</button>
              {!solved && (
                <>
                  <button className="btn btn-sm" type="button" onClick={() => setFlipped((f) => !f)}>{trainerMessages.flip}</button>
                  <button className="btn btn-sm" type="button" onClick={handleRestart}>{trainerMessages.restart}</button>
                </>
              )}
            </div>
          </div>
        </>
      )}

      <div style={{ textAlign: 'center', marginTop: 16, color: '#666', fontSize: 12 }}>
        {trainerMessages.clickHint}
      </div>
    </div>
  );
}