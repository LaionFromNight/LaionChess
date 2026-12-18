import { useState, useEffect, useRef, useCallback } from 'react';
import { parseFen, toFen } from '../chess/fen';
import { createInitialState, executeMove, findKing, getLegalMoves } from '../chess/logic';
import { resolveSan } from '../chess/san';
import type { GameState, PieceColor, Position } from '../chess/types';
import { useSettings } from '../settings/useSettings';
import { playForMove } from '../sound/soundEngine';
import Board from '../components/Board';
import { useFitBoardSize } from '../board/useBoardLayout';
import { loadStormBest, saveStormBest, type StormBest } from '../puzzles/stormState';
import type { Puzzle } from './DailyPuzzleView';
import stormMessages from '../locales/puzzleStorm/en.json';
import { computePuzzleHint, nextHintStage, type HintStage } from '../puzzles/puzzleHints';

// Storm timing (seconds). A correct solve extends the clock; the cap keeps a
// run finite even for a perfect streak.
const START_SECONDS = 60;
const CORRECT_BONUS = 15;
const MAX_SECONDS = 90;
const NEXT_PUZZLE_MS = 700;
const OPP_MOVE_MS = 550;

interface Props {
  /** Leave the storm and return to the daily/practice puzzle view. */
  onExit: () => void;
}

type Phase = 'ready' | 'playing' | 'over';

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function PuzzleStormView({ onExit }: Props) {
  const { settings, setSetting } = useSettings();
  // LC-92: the hint banner below keeps its space (visibility), so the reserve
  // covers the banner too and the board never jumps when a hint appears.
  const { ref: fitRef, size: boardSize } = useFitBoardSize(settings.boardMax, { reserveHeight: 310 });

  const [pool, setPool] = useState<Puzzle[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Current puzzle + board (mirrors the daily-puzzle solve flow).
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [currentFen, setCurrentFen] = useState('');
  const [gameState, setGameState] = useState<GameState>(() => createInitialState());
  const [userSolutions, setUserSolutions] = useState<string[]>([]);
  const [selectedPos, setSelectedPos] = useState<{ row: number; col: number } | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Position; to: Position } | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [locked, setLocked] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [hintStage, setHintStage] = useState<HintStage>('none');
  const restartToken = useRef(0);

  // Storm state.
  const [phase, setPhase] = useState<Phase>('ready');
  const [timeLeft, setTimeLeft] = useState(START_SECONDS);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [runBestStreak, setRunBestStreak] = useState(0);
  const [best, setBest] = useState<StormBest>(() => loadStormBest());
  const [isNewRecord, setIsNewRecord] = useState(false);

  // Load the puzzle pool once.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch('courses/puzzles.json');
        if (!res.ok) throw new Error('No puzzles available. Check public/courses/puzzles.json');
        const raw = await res.json();
        const list: Puzzle[] = (raw as any[]).map(p => ({
          ...p, color: p.fen.split(' ')[1] === 'w' ? 'white' : 'black',
        }));
        if (!list.length) throw new Error('No puzzles available.');
        if (alive) setPool(list);
      } catch (e) {
        if (alive) setLoadError(e instanceof Error ? e.message : 'Failed to load puzzles');
      }
    })();
    return () => { alive = false; };
  }, []);

  const state = parseFen(currentFen) ?? gameState;
  const legalMoves = selectedPos
    ? getLegalMoves(state.board, selectedPos, state.enPassantTarget,
      state.whiteCanCastleKingside, state.whiteCanCastleQueenside,
      state.blackCanCastleKingside, state.blackCanCastleQueenside)
    : [];
  const userColor: PieceColor = puzzle?.color ?? 'white';
  const userMoveCount = Math.ceil((puzzle?.solution?.length ?? 0) / 2);

  // Staged hint (piece → move → solution) for the current puzzle progress.
  const hint = (hintStage === 'piece' || hintStage === 'move') && puzzle
    ? computePuzzleHint(state, puzzle.solution, userSolutions.length)
    : null;
  const onHint = () => setHintStage((s) => nextHintStage(s));

  // Countdown while playing.
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => setTimeLeft(t => (t <= 0 ? 0 : t - 1)), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  // End the storm when the clock hits zero, banking the personal best.
  useEffect(() => {
    if (phase !== 'playing' || timeLeft > 0) return;
    const record = score > best.bestScore || runBestStreak > best.bestStreak;
    setBest(saveStormBest(score, runBestStreak));
    setIsNewRecord(record);
    setPhase('over');
  }, [phase, timeLeft, score, runBestStreak, best]);

  const drawPuzzle = useCallback((excludeId?: string): Puzzle | null => {
    if (!pool.length) return null;
    const candidates = excludeId && pool.length > 1 ? pool.filter(p => p.id !== excludeId) : pool;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }, [pool]);

  const applyPuzzle = useCallback((p: Puzzle) => {
    restartToken.current++;
    setPuzzle(p);
    setCurrentFen(p.fen);
    const st = parseFen(p.fen);
    if (st) setGameState(st);
    setSelectedPos(null);
    setUserSolutions([]);
    setLastMove(null);
    setFeedback(null);
    setFeedbackMsg('');
    setLocked(false);
    setFlipped(false);
    setHintStage('none');
  }, []);

  const startStorm = useCallback(() => {
    const first = drawPuzzle();
    if (!first) return;
    setScore(0);
    setStreak(0);
    setRunBestStreak(0);
    setIsNewRecord(false);
    setTimeLeft(START_SECONDS);
    setBest(loadStormBest());
    applyPuzzle(first);
    setPhase('playing');
  }, [applyPuzzle, drawPuzzle]);

  const handleSquareClick = (row: number, col: number) => {
    if (phase !== 'playing' || locked) return;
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
    phase === 'playing' && !locked && state.board[pos.row][pos.col]?.color === userColor;

  const hintOverlay = hint ? (
    <>
      <div className="lc-hint-from" style={{ left: `${hint.from.col * 12.5}%`, top: `${hint.from.row * 12.5}%` }} />
      {hintStage === 'move' && (
        <div className="lc-hint-to" style={{ left: `${hint.to.col * 12.5}%`, top: `${hint.to.row * 12.5}%` }} />
      )}
    </>
  ) : null;

  const handleDestClick = (toRow: number, toCol: number, fromPos?: Position) => {
    if (locked || phase !== 'playing') return;
    const from = fromPos ?? selectedPos;
    if (!from) return;
    const legal = getLegalMoves(state.board, from, state.enPassantTarget,
      state.whiteCanCastleKingside, state.whiteCanCastleQueenside,
      state.blackCanCastleKingside, state.blackCanCastleQueenside);
    if (!legal.some(m => m.row === toRow && m.col === toCol)) { setSelectedPos(null); return; }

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
      // A miss breaks the streak but the storm runs on until the clock ends.
      setStreak(0);
      setFeedback('wrong');
      setFeedbackMsg('Wrong move.');
      const token = restartToken.current;
      setTimeout(() => { if (restartToken.current === token) { setFeedback(null); setFeedbackMsg(''); } }, 1200);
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
    setFeedback('correct');

    if (newUserSolutions.length >= userMoveCount) {
      // Solved: score, streak, and a time bonus, then the next puzzle — unless
      // the full solution was revealed (hint stage 'solution'): that completion
      // still advances the storm, but adds no point, no bonus, no streak
      // extension and no record (LC-126). The saved best carries no hint info,
      // so old records are kept as they are and never marked hint-free.
      const revealed = hintStage === 'solution';
      if (!revealed) {
        const newStreak = streak + 1;
        setScore(score + 1);
        setStreak(newStreak);
        setRunBestStreak(m => Math.max(m, newStreak));
        setTimeLeft(t => Math.min(t + CORRECT_BONUS, MAX_SECONDS));
        setFeedbackMsg(`Solved! +${CORRECT_BONUS}s`);
      } else {
        setFeedbackMsg(stormMessages.revealedSolved);
      }
      setLocked(true);
      const token = ++restartToken.current;
      setTimeout(() => {
        if (restartToken.current !== token) return;
        const next = drawPuzzle(puzzle?.id);
        if (next) applyPuzzle(next);
        else { setLocked(false); setFeedback(null); setFeedbackMsg(''); }
      }, NEXT_PUZZLE_MS);
      return;
    }

    // The opponent's next move (odd index) plays automatically.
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
    }
  };

  const statBox = (label: string, value: string | number, urgent = false): React.CSSProperties => ({
    flex: 1, textAlign: 'center', padding: '8px 4px', borderRadius: 10,
    background: urgent ? 'var(--bad-soft)' : 'var(--surface-2)',
    border: `1px solid ${urgent ? 'var(--bad)' : 'var(--line)'}`,
  });

  const cardStyle: React.CSSProperties = {
    textAlign: 'center', padding: 28, borderRadius: 12, maxWidth: 460, margin: '0 auto',
    background: 'var(--surface-2)', border: '1px solid var(--line)',
  };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '0 0 20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <span style={{
          display: 'inline-block', padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
          background: 'var(--accent-soft)', border: '1px solid var(--accent)', color: 'var(--accent)',
        }}>
          ⚡ {stormMessages.badge}
        </span>
        <button className="btn btn-sm" type="button" onClick={onExit}>{stormMessages.back}</button>
      </div>

      {phase === 'ready' && (
        <div style={cardStyle}>
          <div style={{ fontSize: 44, marginBottom: 8 }}>⚡</div>
          <p style={{ color: 'var(--text-dim)', margin: '0 0 16px' }}>{stormMessages.intro}</p>
          <p style={{ color: 'var(--text-faint)', margin: '0 0 20px', fontSize: 14 }}>
            {stormMessages.bestLine.replace('{score}', String(best.bestScore)).replace('{streak}', String(best.bestStreak))}
          </p>
          <button className="btn btn-primary" type="button" onClick={startStorm} disabled={!!loadError || !pool.length}>
            {stormMessages.start}
          </button>
          {loadError && <p style={{ color: 'var(--bad)', margin: '12px 0 0' }}>{loadError}</p>}
        </div>
      )}

      {phase === 'over' && (
        <div style={cardStyle}>
          <div style={{ fontSize: 44, marginBottom: 8 }}>🌩️</div>
          <h3 style={{ margin: '0 0 8px' }}>{stormMessages.overTitle}</h3>
          <p style={{ margin: '0 0 4px', fontSize: 18 }}>
            {stormMessages.resultLine
              .replace('{score}', String(score))
              .replace('{plural}', score === 1 ? '' : 's')
              .replace('{streak}', String(runBestStreak))}
          </p>
          {isNewRecord && <p style={{ color: 'var(--ok)', margin: '0 0 4px', fontWeight: 600 }}>{stormMessages.newBest}</p>}
          <p style={{ color: 'var(--text-faint)', margin: '0 0 20px', fontSize: 14 }}>
            {stormMessages.bestLine.replace('{score}', String(best.bestScore)).replace('{streak}', String(best.bestStreak))}
          </p>
          <button className="btn btn-primary" type="button" onClick={startStorm}>{stormMessages.playAgain}</button>
        </div>
      )}

      {phase === 'playing' && puzzle && (
        <div className="board-page">
        <div className="board-main" ref={fitRef}>
          <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
            <div style={statBox(stormMessages.time, fmtTime(timeLeft), timeLeft <= 10)}>
              <div style={{ fontSize: 22, fontWeight: 700, color: timeLeft <= 10 ? 'var(--bad)' : '#fff' }}>{fmtTime(timeLeft)}</div>
              <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{stormMessages.time}</div>
            </div>
            <div style={statBox(stormMessages.solved, score)}>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{score}</div>
              <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{stormMessages.solved}</div>
            </div>
            <div style={statBox(stormMessages.streak, streak)}>
              <div style={{ fontSize: 22, fontWeight: 700, color: streak > 0 ? 'var(--ok)' : '#fff' }}>{streak}</div>
              <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{stormMessages.streak}</div>
            </div>
          </div>

          <div
            aria-live="polite"
            style={{
              minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
              padding: '8px 20px', borderRadius: 8, marginBottom: 14,
              visibility: feedback ? 'visible' : 'hidden',
              background: feedback === 'correct' ? 'var(--ok-soft)' : 'var(--bad-soft)',
              border: `1px solid ${feedback === 'correct' ? 'var(--ok)' : 'var(--bad)'}`,
              color: feedback === 'correct' ? 'var(--ok)' : 'var(--bad)', fontSize: 15, fontWeight: 500,
            }}
          >
            {feedbackMsg || '\u00A0'}
          </div>

          {/* LC-92: the banner keeps its space (visibility) so showing a hint never shifts the board. */}
          {puzzle && (
            <div style={{ textAlign: 'center', padding: '8px 16px', borderRadius: 8, marginBottom: 14, background: 'var(--warn-soft)', border: '1px solid var(--warn)', color: 'var(--warn)', fontSize: 14, visibility: hintStage === 'none' ? 'hidden' : 'visible' }}>
              {hintStage === 'move' && hint
                ? stormMessages.hintMove.replace('{san}', hint.san)
                : hintStage === 'solution'
                  ? stormMessages.hintSolution.replace('{moves}', puzzle.solution.join(' '))
                  : hintStage === 'none'
                    ? '\u00A0'
                    : stormMessages.hintPiece}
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
              overlay={hintOverlay}
            />
          </div>
        </div>

        <div className="panel">
              <div style={{ background: 'var(--surface-2)', borderRadius: 10, padding: 14, border: '1px solid var(--line)' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                  <span style={{ background: 'var(--accent)', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: '#fff' }}>{puzzle.rating}</span>
                  <span style={{ background: 'var(--warn)', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: '#fff' }}>{puzzle.theme}</span>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-dim)' }}>{puzzle.description}</p>
              </div>
              <button className="btn btn-sm" type="button" onClick={onHint}>💡 {stormMessages.hint}</button>
              <button className="btn btn-sm" type="button" onClick={() => setFlipped(f => !f)}>{stormMessages.flip}</button>
        </div>
      </div>
      )}
    </div>
  );
}