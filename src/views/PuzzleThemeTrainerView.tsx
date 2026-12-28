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
  const { settings, setSetting } = useSettings();
  const { ref: fitRef, size: boardSize } = useFitBoardSize(settings.boardMax, { reserveHeight: 260 });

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
  const [lastMove, setLastMove] = useState<{ from: Position; to: Position } | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [locked, setLocked] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const restartToken = useRef(0);

  const applyPuzzle = (p: Puzzle) => {
    restartToken.current++;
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
    playForMove(state, newState, from, { row: toRow, col: toCol });
    setLastMove({ from, to: { row: toRow, col: toCol } });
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

  const handleRestart = () => { if (puzzle) applyPuzzle(puzzle); };

  const inputStyle: React.CSSProperties = {
    background: 'var(--bg-2)', color: 'var(--text)', border: '1px solid var(--line-2)', borderRadius: 6,
    padding: '4px 6px', fontSize: 13, width: 78,
  };
  const selectStyle: React.CSSProperties = {
    ...inputStyle, width: 'auto', maxWidth: 160,
  };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '0 0 20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <span style={{
          display: 'inline-block', padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
          background: 'rgba(185, 154, 245, 0.13)', border: '1px solid var(--magenta)', color: 'var(--magenta)',
        }}>
          🎯 {trainerMessages.badge}
        </span>
        <button className="btn btn-sm" type="button" onClick={onExit}>{trainerMessages.back}</button>
      </div>

      {/* Filter bar */}
      <div style={{
        display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'center',
        background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 10,
        padding: '12px 16px', marginBottom: 14,
      }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-dim)' }}>
          {trainerMessages.themeLabel}
          <select style={selectStyle} value={filter.theme ?? ''}
            onChange={(e) => updateFilter({ theme: e.target.value || null }, true)}>
            <option value="">{trainerMessages.anyTheme}</option>
            {themes.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-dim)' }}>
          {trainerMessages.mateInLabel}
          <select style={selectStyle} value={filter.mateIn ?? ''}
            onChange={(e) => updateFilter({ mateIn: e.target.value ? Number(e.target.value) : null }, true)}>
            <option value="">{trainerMessages.anyMateIn}</option>
            {mateIns.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-dim)' }}>
          {trainerMessages.ratingLabel} · {trainerMessages.minRating}
          <input style={inputStyle} type="number" placeholder={String(ratingBounds.min)}
            value={filter.minRating ?? ''} min={ratingBounds.min} max={ratingBounds.max}
            onChange={(e) => updateFilter({ minRating: e.target.value ? Number(e.target.value) : null }, false)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-dim)' }}>
          {trainerMessages.ratingLabel} · {trainerMessages.maxRating}
          <input style={inputStyle} type="number" placeholder={String(ratingBounds.max)}
            value={filter.maxRating ?? ''} min={ratingBounds.min} max={ratingBounds.max}
            onChange={(e) => updateFilter({ maxRating: e.target.value ? Number(e.target.value) : null }, false)} />
        </label>
        <span style={{ fontSize: 13, color: matches.length ? 'var(--ok)' : 'var(--warn)', paddingBottom: 6 }}>
          {matches.length ? trainerMessages.matchCount.replace('{n}', String(matches.length)) : trainerMessages.noMatch}
        </span>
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
              {puzzle.theme} · {trainerMessages.ratingBadge.replace('{n}', String(puzzle.rating))}
            </h3>
            <p style={{ color: 'var(--text-faint)', margin: 0, fontSize: 14 }}>
              {trainerMessages.findBestMove
                .replace('{plural}', (puzzle.solution?.length ?? 0) > 1 ? 's' : '')
                .replace('{description}', puzzle.description)}
            </p>
          </div>

          {solved && (
            <div style={{ textAlign: 'center', padding: 18, borderRadius: 12, background: 'var(--ok-soft)', border: '1px solid var(--ok)', marginBottom: 16 }}>
              <div style={{ fontSize: 40, marginBottom: 6 }}>🎉</div>
              <h3 style={{ margin: '0 0 6px', color: 'var(--ok)' }}>{trainerMessages.solvedTitle}</h3>
              <p style={{ margin: '0 0 12px', color: 'var(--text-dim)', fontSize: 14 }}>
                {trainerMessages.solutionLabel}: <span style={{ fontFamily: 'monospace', color: 'var(--ok)' }}>{puzzle.solution.join(' ')}</span>
              </p>
              <MotifExplanation theme={puzzle.theme} />
              <button className="btn btn-primary btn-sm" type="button" onClick={handleNewPuzzle}>{trainerMessages.newPuzzle}</button>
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
                  <span style={{ background: 'var(--magenta)', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: '#fff' }}>{lengthLabel(puzzle, trainerMessages)}</span>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-dim)' }}>
                  {locked && !solved ? trainerMessages.autoMove.replace('{color}', colorName) : trainerMessages.toMove.replace('{color}', colorName)}
                </p>
                {!solved && userMoveCount > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{trainerMessages.progressLabel}</span>
                    <div style={{ height: 6, background: 'var(--surface-3)', borderRadius: 3, overflow: 'hidden', marginTop: 4 }}>
                      <div style={{ height: '100%', width: `${(userSolutions.length / userMoveCount) * 100}%`, background: 'var(--ok)', borderRadius: 3, transition: 'width 0.3s' }} />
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
      )}

      <div style={{ textAlign: 'center', marginTop: 16, color: 'var(--text-faint)', fontSize: 12 }}>
        {trainerMessages.clickHint}
      </div>
    </div>
  );
}