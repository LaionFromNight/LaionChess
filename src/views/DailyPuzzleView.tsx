import { useState, useEffect, useRef } from 'react';
import { parseFen, toFen } from '../chess/fen';
import { createInitialState, executeMove, findKing, getLegalMoves } from '../chess/logic';
import { resolveSan } from '../chess/san';
import type { GameState, Position, PieceColor } from '../chess/types';
import { useSettings } from '../settings/useSettings';
import { playForMove } from '../sound/soundEngine';
import Board from '../components/Board';
import { useFitBoardSize } from '../board/useBoardLayout';
import { recordPuzzleSolved } from '../achievements/achievementStore';
import { loadDailyRecord, saveDailySolved, type DailyPuzzleRecord } from '../puzzles/dailyState';
import dailyMessages from '../locales/dailyPuzzle/en.json';
import PuzzleStormView from './PuzzleStormView';
import PuzzleThemeTrainerView from './PuzzleThemeTrainerView';
import PuzzleRatedView from './PuzzleRatedView';
import PuzzleThemeStatsView from './PuzzleThemeStatsView';
import PuzzleMotifsView from './PuzzleMotifsView';
import { computePuzzleHint, nextHintStage, type HintStage } from '../puzzles/puzzleHints';
import MotifExplanation from '../components/MotifExplanation';

export interface Puzzle {
  id: string;
  fen: string;
  solution: string[];
  theme: string;
  rating: number;
  mateIn: number;
  description: string;
  color: PieceColor;
}

let puzzleCache: Puzzle[] | null = null;
let fetchPromise: Promise<Puzzle[]> | null = null;

async function loadPuzzles(): Promise<Puzzle[]> {
  if (puzzleCache) return puzzleCache;
  if (!fetchPromise) {
    fetchPromise = (async () => {
      try {
        const res = await fetch('courses/puzzles.json');
        if (res.ok) {
          const raw = await res.json();
          puzzleCache = (raw as any[]).map((p: any) => ({
            ...p,
            color: p.fen.split(' ')[1] === 'w' ? 'white' : 'black',
          } as Puzzle));
          return puzzleCache;
        }
      } catch {}
      return [];
    })();
  }
  return fetchPromise;
}

export async function fetchRandomPuzzle(): Promise<Puzzle | null> {
  const puzzles = await loadPuzzles();
  if (!puzzles.length) return null;
  const today = new Date();
  const dayOfYear = Math.floor((today.getTime() - new Date(today.getFullYear(), 0, 0).getTime()) / 86400000);
  return puzzles[dayOfYear % puzzles.length];
}

export default function DailyPuzzleView() {
  const { settings, setSetting } = useSettings();
  // LC-92: the hint banner below keeps its space (visibility), so the reserve
  // covers the banner too and the board never jumps when a hint appears.
  // LC-127: header + banners above the board measure ~329 px on Chrome 159
  // (phones), so the reserve must cover that plus a margin — 310 let the board
  // bottom slip 6–9 px past the viewport on 375×667 and 834×1111.
  const { ref: fitRef, size: boardSize } = useFitBoardSize(settings.boardMax, { reserveHeight: 340 });

  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentFen, setCurrentFen] = useState<string>('');
  const [currentTurn, setCurrentTurn] = useState<PieceColor>('white');
  const [gameState, setGameState] = useState<GameState>(() => createInitialState());
  const [userSolutions, setUserSolutions] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [selectedPos, setSelectedPos] = useState<{ row: number; col: number } | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Position; to: Position } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [locked, setLocked] = useState(false);
  const restartToken = useRef(0);
  // Today's puzzle identity + the solve record restored on mount, so a refresh
  // shows the daily as already done and "practice" stays separate from it.
  const [dailyPuzzleId, setDailyPuzzleId] = useState<string | null>(null);
  const [restoredRecord, setRestoredRecord] = useState<DailyPuzzleRecord | null>(null);
  const wasRestoredRef = useRef(false);
  const [stormMode, setStormMode] = useState(false);
  const [trainerMode, setTrainerMode] = useState(false);
  const [ratedMode, setRatedMode] = useState(false);
  const [themeStatsMode, setThemeStatsMode] = useState(false);
  const [motifsMode, setMotifsMode] = useState(false);
  const [hintStage, setHintStage] = useState<HintStage>('none');

  const applyPuzzle = (p: Puzzle) => {
    restartToken.current++;
    setPuzzle(p);
    setCurrentFen(p.fen);
    setCurrentTurn(p.color);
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
    setHintStage('none');
  };

  // Fetch puzzle on mount; if today's puzzle was already solved, restore that state.
  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchRandomPuzzle()
      .then(p => {
        if (p) {
          setDailyPuzzleId(p.id);
          const record = loadDailyRecord();
          if (record && record.puzzleId === p.id) {
            applyPuzzle(p);
            setSolved(true);
            setRestoredRecord(record);
            wasRestoredRef.current = true;
          } else {
            applyPuzzle(p);
          }
        } else {
          setError('No puzzles available. Check public/courses/puzzles.json');
        }
        setLoading(false);
      })
      .catch(err => {
        setError(err.message || 'Failed to load puzzles');
        setLoading(false);
      });
  }, []);

  const state = parseFen(currentFen) ?? gameState;
  const legalMoves = selectedPos ? getLegalMoves(state.board, selectedPos, state.enPassantTarget,
    state.whiteCanCastleKingside, state.whiteCanCastleQueenside,
    state.blackCanCastleKingside, state.blackCanCastleQueenside) : [];

  const userColor = puzzle?.color ?? 'white';
  const userMoveCount = Math.ceil((puzzle?.solution?.length ?? 0) / 2);

  // Staged hint (piece → move → solution) for the current progress.
  const hint = (hintStage === 'piece' || hintStage === 'move') && puzzle
    ? computePuzzleHint(state, puzzle.solution, userSolutions.length)
    : null;
  const onHint = () => setHintStage((s) => nextHintStage(s));

  const handleSquareClick = (row: number, col: number) => {
    if (solved || locked) return;
    const piece = state.board[row][col];
    if (!piece || piece.color !== userColor) return;
    setSelectedPos({ row, col });
  };

  const handleFlip = () => setFlipped(f => !f);

  // Board-level wiring: a click selects one of the user's pieces and moves it to
  // a legal destination; a drag drops the piece straight onto a destination and
  // runs the same solution validation as clicks.
  const handleBoardClick = (pos: Position) => {
    const piece = state.board[pos.row][pos.col];
    if (piece && piece.color === userColor) handleSquareClick(pos.row, pos.col);
    else if (selectedPos) handleDestClick(pos.row, pos.col);
  };

  const canDragPiece = (pos: Position) =>
    !solved && !locked && state.board[pos.row][pos.col]?.color === userColor;

  const hintOverlay = hint ? (
    <>
      <div className="lc-hint-from" style={{ left: `${hint.from.col * 12.5}%`, top: `${hint.from.row * 12.5}%` }} />
      {hintStage === 'move' && (
        <div className="lc-hint-to" style={{ left: `${hint.to.col * 12.5}%`, top: `${hint.to.row * 12.5}%` }} />
      )}
    </>
  ) : null;

  const handleDestClick = (toRow: number, toCol: number, fromPos?: Position) => {
    if (locked || solved) return;
    const from = fromPos ?? selectedPos;
    if (!from) return;
    const legal = getLegalMoves(state.board, from, state.enPassantTarget,
      state.whiteCanCastleKingside, state.whiteCanCastleQueenside,
      state.blackCanCastleKingside, state.blackCanCastleQueenside);
    const isLegal = legal.some(m => m.row === toRow && m.col === toCol);
    if (!isLegal) {
      setSelectedPos(null);
      return;
    }

    const moveFrom = `${String.fromCharCode(97 + from.col)}${8 - from.row}`;
    const moveTo = `${String.fromCharCode(97 + toCol)}${8 - toRow}`;

    // The user plays the even-index moves in the solution (their color always moves first)
    const expectedIdx = userSolutions.length * 2;
    const expectedSan = puzzle?.solution?.[expectedIdx];
    let correct = false;
    if (expectedSan) {
      const resolved = resolveSan(state, expectedSan);
      if (resolved) {
        correct = resolved.from.row === from.row && resolved.from.col === from.col
          && resolved.to.row === toRow && resolved.to.col === toCol;
      } else {
        // Fallback: relaxed destination-coordinate match
        const coordMatch = expectedSan.trim().toLowerCase().match(/[a-h][1-8]/);
        const expectedCoord = coordMatch ? coordMatch[0].toLowerCase() : null;
        correct = !!expectedCoord && moveTo.toLowerCase() === expectedCoord;
      }
    }

    if (!correct) {
      setFeedback('wrong');
      setFeedbackMsg('Wrong move.');
      setTimeout(() => { setFeedback(null); setFeedbackMsg(''); }, 2000);
      setSelectedPos(null);
      return;
    }

    const to = { row: toRow, col: toCol };
    const newState = executeMove(state, from, to);
    playForMove(state, newState, from, to);
    setLastMove({ from, to });
    const newUserSolutions = [...userSolutions, `${moveFrom}${moveTo}`];
    setUserSolutions(newUserSolutions);
    setGameState(newState);
    setCurrentFen(toFen(newState));
    setCurrentTurn(newState.currentTurn);
    setSelectedPos(null);
    setFeedback('correct');
    setFeedbackMsg('Correct!');

    if (newUserSolutions.length >= userMoveCount) {
      setSolved(true);
      setFeedback('correct');
      setFeedbackMsg('Puzzle Solved!');
      if (puzzle) {
        // A restored daily re-play must not double-count the achievement.
        if (!wasRestoredRef.current) recordPuzzleSolved(puzzle.id, puzzle.theme);
        if (puzzle.id === dailyPuzzleId) saveDailySolved(puzzle.id, newUserSolutions.length);
      }
      return;
    }

    // The opponent's next move (odd index) is played automatically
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
          setCurrentTurn(oppState.currentTurn);
        }
        setFeedback(null);
        setFeedbackMsg('');
        setLocked(false);
      }, 650);
    }
  };

  const handleRestart = () => {
    if (puzzle) applyPuzzle(puzzle);
  };

  const handleNextPuzzle = () => {
    const list = puzzleCache ?? [];
    if (!list.length || !puzzle) return;
    const idx = list.findIndex(p => p.id === puzzle.id);
    const next = list[(idx + 1) % list.length];
    applyPuzzle(next);
    setRestoredRecord(null); // extra practice is never "today's" puzzle
  };

  const handleBackToToday = () => {
    if (!dailyPuzzleId) return;
    const daily = (puzzleCache ?? []).find(p => p.id === dailyPuzzleId);
    if (!daily) return;
    applyPuzzle(daily);
    const record = loadDailyRecord();
    if (record && record.puzzleId === dailyPuzzleId) {
      setSolved(true);
      setRestoredRecord(record);
    } else {
      setRestoredRecord(null);
    }
  };

  const isPractice = !!puzzle && !!dailyPuzzleId && puzzle.id !== dailyPuzzleId;
  const solvedTimeLabel = restoredRecord
    ? new Date(restoredRecord.solvedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';

  if (stormMode) return <PuzzleStormView onExit={() => setStormMode(false)} />;
  if (trainerMode) return <PuzzleThemeTrainerView onExit={() => setTrainerMode(false)} />;
  if (ratedMode) return <PuzzleRatedView onExit={() => setRatedMode(false)} />;
  if (themeStatsMode) return <PuzzleThemeStatsView onExit={() => setThemeStatsMode(false)} />;
  if (motifsMode) return <PuzzleMotifsView onExit={() => setMotifsMode(false)} />;

  return (
    <div className="board-page">
    <div className="board-main" ref={fitRef}>
      <div style={{ textAlign: 'center', marginBottom: 20 }}>
        <span style={{
          display: 'inline-block', marginBottom: 8, padding: '2px 10px', borderRadius: 12,
          fontSize: 12, fontWeight: 600,
          background: isPractice ? 'var(--warn-soft)' : 'var(--ok-soft)',
          border: `1px solid ${isPractice ? 'var(--warn)' : 'var(--ok)'}`,
          color: isPractice ? 'var(--warn)' : 'var(--ok)',
        }}>
          {isPractice ? dailyMessages.practiceBadge : dailyMessages.todayBadge}
        </span>
        <h2 style={{ margin: 0, fontSize: 'clamp(22px, 3.5vw, 28px)' }}>
          {puzzle ? `${puzzle.theme} • ${puzzle.rating} rating` : 'Loading puzzle...'}
        </h2>
        <p style={{ color: 'var(--text-faint)', margin: '8px 0 0' }}>
          {puzzle ? `Find the best move${puzzle.solution?.length > 1 ? 's' : ''}. ${puzzle.description}` : 'Find the best move.'}
        </p>
        {restoredRecord && solved && (
          <p style={{ color: 'var(--ok)', margin: '8px 0 0', fontSize: 14 }}>
            {dailyMessages.solvedTodayLine
              .replace('{time}', solvedTimeLabel)
              .replace('{moves}', String(restoredRecord.moves))}
          </p>
        )}
        {isPractice && (
          <button className="btn btn-sm" type="button" onClick={handleBackToToday} style={{ marginTop: 10 }}>
            {dailyMessages.backToToday}
          </button>
        )}
      </div>

      <div
        aria-live="polite"
        style={{
          minHeight: 48,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          padding: '10px 20px',
          borderRadius: 8,
          marginBottom: 16,
          visibility: feedback ? 'visible' : 'hidden',
          background: feedback === 'correct' ? 'var(--ok-soft)' : 'var(--bad-soft)',
          border: `1px solid ${feedback === 'correct' ? 'var(--ok)' : 'var(--bad)'}`,
          color: feedback === 'correct' ? 'var(--ok)' : 'var(--bad)',
          fontSize: 16,
          fontWeight: 500,
        }}
      >
        {feedbackMsg || '\u00A0'}
      </div>

      {/* LC-92: the banner keeps its space (visibility) so showing a hint never shifts the board. */}
      {puzzle && (
        <div style={{ textAlign: 'center', padding: '8px 16px', borderRadius: 8, marginBottom: 14, background: 'var(--warn-soft)', border: '1px solid var(--warn)', color: 'var(--warn)', fontSize: 14, visibility: hintStage === 'none' ? 'hidden' : 'visible' }}>
          {hintStage === 'move' && hint
            ? dailyMessages.hintMove.replace('{san}', hint.san)
            : hintStage === 'solution'
              ? dailyMessages.hintSolution.replace('{moves}', puzzle.solution.join(' '))
              : hintStage === 'none'
                ? '\u00A0'
                : dailyMessages.hintPiece}
        </div>
      )}

      {solved && (
        <div style={{ textAlign: 'center', padding: 20, borderRadius: 12, background: 'var(--ok-soft)', border: '1px solid var(--ok)', marginBottom: 20 }}>
          <div style={{ fontSize: 48, marginBottom: 8 }}>🏆</div>
          <h3 style={{ margin: 0, color: 'var(--ok)' }}>
            {restoredRecord ? dailyMessages.homeSolvedToday : 'Puzzle Solved!'}
          </h3>
          <p style={{ margin: '4px 0 0', color: 'var(--text-faint)' }}>
            Solution: {puzzle?.solution.join(' ')}
          </p>
          {puzzle && <MotifExplanation theme={puzzle.theme} />}
          <button className="btn btn-primary btn-sm" type="button" onClick={handleNextPuzzle} style={{ marginTop: 12 }}>
            {isPractice ? dailyMessages.nextPuzzle : dailyMessages.practiceAnother}
          </button>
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

      <div style={{ textAlign: 'center', marginTop: 16, color: 'var(--text-faint)', fontSize: 12 }}>
        <span>Click or drag a piece, then a destination square • ↻ to restart</span>
      </div>
    </div>

    <div className="panel">
          {puzzle ? (
            <>
              <div style={{ background: 'var(--surface-2)', borderRadius: 10, padding: 16, border: '1px solid var(--line)' }}>
                <h3 style={{ margin: '0 0 8px', fontSize: 18 }}>{puzzle.theme} Puzzle</h3>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ background: 'var(--accent)', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: '#fff' }}>{puzzle.rating}</span>
                  <span style={{ background: 'var(--warn)', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: '#fff' }}>{puzzle.theme}</span>
                  <span style={{ background: 'var(--magenta)', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: '#fff' }}>{puzzle.mateIn} move{puzzle.mateIn > 1 ? 's' : ''}</span>
                </div>
                <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-faint)' }}>
                  {locked ? `${currentTurn === 'white' ? 'White' : 'Black'} (auto)` : `${userColor === 'white' ? 'White' : 'Black'} to move`}
                </p>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-dim)' }}>
                  {puzzle.description}
                </p>
              </div>

              {solved && puzzle.solution.length > 0 && (
                <div style={{ background: 'var(--surface-2)', borderRadius: 10, padding: 16, border: '1px solid var(--line)' }}>
                  <h4 style={{ margin: '0 0 8px', fontSize: 14, color: 'var(--ok)' }}>Solution</h4>
                  <div style={{ fontFamily: 'monospace', fontSize: 14 }}>
                    {puzzle.solution.map((m, i) => (
                      <span key={i}>
                        {i % 2 === 0 && <span style={{ color: 'var(--text-faint)' }}>{Math.floor(i / 2) + 1}.</span>}
                        <span style={{ color: 'var(--ok)' }}>{m}</span>{' '}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {!solved && userMoveCount > 0 && (
                <div style={{ background: 'var(--surface-2)', borderRadius: 10, padding: 12, border: '1px solid var(--line)' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>Progress: </span>
                  <div style={{ height: 6, background: 'var(--surface-3)', borderRadius: 3, overflow: 'hidden', marginTop: 4 }}>
                    <div style={{ height: '100%', width: `${(userSolutions.length / userMoveCount) * 100}%`, background: 'var(--ok)', borderRadius: 3, transition: 'width 0.3s' }} />
                  </div>
                </div>
              )}
            </>
          ) : loading ? (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-faint)' }}>Loading puzzle...</div>
          ) : (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--bad)' }}>{error}</div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button className="btn btn-primary btn-sm" type="button" onClick={() => setStormMode(true)}>
              {dailyMessages.playStorm}
            </button>
            <button className="btn btn-sm" type="button" onClick={() => setTrainerMode(true)}>
              {dailyMessages.playTrainer}
            </button>
            <button className="btn btn-sm" type="button" onClick={() => setRatedMode(true)}>
              {dailyMessages.playRated}
            </button>
            <button className="btn btn-sm" type="button" onClick={() => setThemeStatsMode(true)}>
              {dailyMessages.playThemeStats}
            </button>
            <button className="btn btn-sm" type="button" onClick={() => setMotifsMode(true)}>
              {dailyMessages.playMotifs}
            </button>
            {!solved && (
              <>
                <button className="btn btn-sm" type="button" onClick={onHint}>💡 {dailyMessages.hint}</button>
                <button className="btn btn-sm" type="button" onClick={handleFlip}>⇅ Flip Board</button>
                <button className="btn btn-sm" type="button" onClick={handleRestart}>↻ Restart</button>
              </>
            )}
          </div>
      </div>
    </div>
  );
}
