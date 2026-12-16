import { useState, useEffect, useRef, useCallback } from 'react';
import { parseFen, toFen } from '../chess/fen';
import { createInitialState, executeMove, getLegalMoves, getPieceLabel } from '../chess/logic';
import { resolveSan } from '../chess/san';
import type { GameState, PieceColor, PieceType } from '../chess/types';
import { useSettings, BOARD_THEMES } from '../settings/useSettings';
import { pieceSrc } from '../board/pieceSrc';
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
  const { settings } = useSettings();
  const theme = BOARD_THEMES[settings.boardTheme] ?? BOARD_THEMES.classic;

  const [pool, setPool] = useState<Puzzle[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Current puzzle + board (mirrors the daily-puzzle solve flow).
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [currentFen, setCurrentFen] = useState('');
  const [gameState, setGameState] = useState<GameState>(() => createInitialState());
  const [userSolutions, setUserSolutions] = useState<string[]>([]);
  const [selectedPos, setSelectedPos] = useState<{ row: number; col: number } | null>(null);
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

  const [winWidth, setWinWidth] = useState(() => typeof window !== 'undefined' ? window.innerWidth : 1280);
  useEffect(() => {
    const onResize = () => setWinWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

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
  const rows = flipped ? [...state.board].reverse().map(r => [...r].reverse()) : state.board;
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

  const handleDestClick = (toRow: number, toCol: number) => {
    if (!selectedPos || locked || phase !== 'playing') return;
    const from = selectedPos;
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
    const newUserSolutions = [...userSolutions, `${moveFrom}${moveTo}`];
    setUserSolutions(newUserSolutions);
    setGameState(newState);
    setCurrentFen(toFen(newState));
    setSelectedPos(null);
    setFeedback('correct');

    if (newUserSolutions.length >= userMoveCount) {
      // Solved: score, streak, and a time bonus, then the next puzzle.
      const newStreak = streak + 1;
      setScore(score + 1);
      setStreak(newStreak);
      setRunBestStreak(m => Math.max(m, newStreak));
      setTimeLeft(t => Math.min(t + CORRECT_BONUS, MAX_SECONDS));
      setFeedbackMsg(`Solved! +${CORRECT_BONUS}s`);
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
    background: urgent ? 'rgba(244, 67, 54, 0.15)' : 'rgba(255, 255, 255, 0.04)',
    border: `1px solid ${urgent ? '#f44336' : '#333'}`,
  });

  const cardStyle: React.CSSProperties = {
    textAlign: 'center', padding: 28, borderRadius: 12, maxWidth: 460, margin: '0 auto',
    background: 'rgba(255, 255, 255, 0.03)', border: '1px solid #333',
  };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: winWidth < 640 ? '12px 12px 20px' : '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <span style={{
          display: 'inline-block', padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
          background: 'rgba(33, 150, 243, 0.15)', border: '1px solid #2196f3', color: '#2196f3',
        }}>
          ⚡ {stormMessages.badge}
        </span>
        <button className="btn btn-sm" type="button" onClick={onExit}>{stormMessages.back}</button>
      </div>

      {phase === 'ready' && (
        <div style={cardStyle}>
          <div style={{ fontSize: 44, marginBottom: 8 }}>⚡</div>
          <p style={{ color: '#ccc', margin: '0 0 16px' }}>{stormMessages.intro}</p>
          <p style={{ color: '#888', margin: '0 0 20px', fontSize: 14 }}>
            {stormMessages.bestLine.replace('{score}', String(best.bestScore)).replace('{streak}', String(best.bestStreak))}
          </p>
          <button className="btn btn-primary" type="button" onClick={startStorm} disabled={!!loadError || !pool.length}>
            {stormMessages.start}
          </button>
          {loadError && <p style={{ color: '#f44336', margin: '12px 0 0' }}>{loadError}</p>}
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
          {isNewRecord && <p style={{ color: '#4caf50', margin: '0 0 4px', fontWeight: 600 }}>{stormMessages.newBest}</p>}
          <p style={{ color: '#888', margin: '0 0 20px', fontSize: 14 }}>
            {stormMessages.bestLine.replace('{score}', String(best.bestScore)).replace('{streak}', String(best.bestStreak))}
          </p>
          <button className="btn btn-primary" type="button" onClick={startStorm}>{stormMessages.playAgain}</button>
        </div>
      )}

      {phase === 'playing' && puzzle && (
        <>
          <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
            <div style={statBox(stormMessages.time, fmtTime(timeLeft), timeLeft <= 10)}>
              <div style={{ fontSize: 22, fontWeight: 700, color: timeLeft <= 10 ? '#f44336' : '#fff' }}>{fmtTime(timeLeft)}</div>
              <div style={{ fontSize: 11, color: '#888' }}>{stormMessages.time}</div>
            </div>
            <div style={statBox(stormMessages.solved, score)}>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{score}</div>
              <div style={{ fontSize: 11, color: '#888' }}>{stormMessages.solved}</div>
            </div>
            <div style={statBox(stormMessages.streak, streak)}>
              <div style={{ fontSize: 22, fontWeight: 700, color: streak > 0 ? '#4caf50' : '#fff' }}>{streak}</div>
              <div style={{ fontSize: 11, color: '#888' }}>{stormMessages.streak}</div>
            </div>
          </div>

          <div
            aria-live="polite"
            style={{
              minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
              padding: '8px 20px', borderRadius: 8, marginBottom: 14,
              visibility: feedback ? 'visible' : 'hidden',
              background: feedback === 'correct' ? 'rgba(76, 175, 80, 0.15)' : 'rgba(244, 67, 54, 0.15)',
              border: `1px solid ${feedback === 'correct' ? '#4caf50' : '#f44336'}`,
              color: feedback === 'correct' ? '#4caf50' : '#f44336', fontSize: 15, fontWeight: 500,
            }}
          >
            {feedbackMsg || '\u00A0'}
          </div>

          {hintStage !== 'none' && puzzle && (
            <div style={{ textAlign: 'center', padding: '8px 16px', borderRadius: 8, marginBottom: 14, background: 'rgba(255, 213, 79, 0.12)', border: '1px solid #c9a227', color: '#e0c04f', fontSize: 14 }}>
              {hintStage === 'move' && hint
                ? stormMessages.hintMove.replace('{san}', hint.san)
                : hintStage === 'solution'
                  ? stormMessages.hintSolution.replace('{moves}', puzzle.solution.join(' '))
                  : stormMessages.hintPiece}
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
                  const isLegalHighlight = legalMoves.some(m => m.row === boardRow && m.col === boardCol);
                  const isHintFrom = hint != null && boardRow === hint.from.row && boardCol === hint.from.col;
                  const isHintTo = hint != null && hintStage === 'move' && boardRow === hint.to.row && boardCol === hint.to.col;
                  const src = piece ? pieceSrc(settings.pieceSet, piece.color, piece.type as PieceType) : null;
                  return (
                    <span key={`${rowIdx}-${colIdx}`} style={{
                      background: light ? theme.light : theme.dark,
                      cursor: (piece && piece.color === userColor && !locked) ? 'pointer' : 'default',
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
                <p style={{ margin: 0, fontSize: 13, color: '#ccc' }}>{puzzle.description}</p>
              </div>
              <button className="btn btn-sm" type="button" onClick={onHint}>💡 {stormMessages.hint}</button>
              <button className="btn btn-sm" type="button" onClick={() => setFlipped(f => !f)}>{stormMessages.flip}</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}