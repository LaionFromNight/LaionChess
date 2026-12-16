import { useEffect, useRef, useState } from 'react';
import type { GameState, PieceColor, PieceType, Position } from '../chess/types';
import { createInitialState, executeMove, findKing, getLegalMoves } from '../chess/logic';
import { toFen } from '../chess/fen';
import { detectTerminal } from '../chess/terminal';
import { SPARRING_LEVELS, sparringEngine } from '../board/sparringEngine';
import { playMove, playCapture, playCheck, setSoundEnabled } from '../sound/soundEngine';
import Board from '../components/Board';
import { useFitBoardSize } from '../board/useBoardLayout';
import { useSettings } from '../settings/useSettings';
import { applyIncrement, flaggedSide, initialClock, secondsLeft, tick, TIME_CONTROLS, type ClockState, type Side, type TimeControl } from '../chess/timeControl';
import msgs from '../locales/engineGame/en.json';
import { exportPgn, gameStateToPgnGame } from '../chess/pgn';
import { savePlayedGame } from '../review/playedGamesState';

const otherSide = (c: PieceColor): PieceColor => (c === 'white' ? 'black' : 'white');
const PROMO: Record<string, PieceType> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
const fromUci = (s: string): Position => ({ col: s.charCodeAt(0) - 97, row: 8 - Number(s[1]) });
const same = (a: Position, b: Position) => a.row === b.row && a.col === b.col;

interface Result { title: string; tone: 'win' | 'lose' | 'draw' }

interface Props { onExit: () => void; onNavigate: (view: string) => void }

export default function EngineGameView({ onExit, onNavigate }: Props) {
  const { settings, setSetting } = useSettings();
  const { ref: fitRef, size: boardSize } = useFitBoardSize(settings.boardMax, { reserveHeight: 220 });

  const [phase, setPhase] = useState<'setup' | 'playing' | 'over'>('setup');
  const [playerSide, setPlayerSide] = useState<PieceColor>('white');
  const [flipOverride, setFlipOverride] = useState(false);
  const [levelIdx, setLevelIdx] = useState(2);
  const [tc, setTc] = useState<TimeControl>(TIME_CONTROLS[1]);
  const [clock, setClock] = useState<ClockState>(() => initialClock(TIME_CONTROLS[1]));
  const [states, setStates] = useState<GameState[]>(() => [createInitialState()]);
  const [selected, setSelected] = useState<Position | null>(null);
  const [thinking, setThinking] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [archived, setArchived] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: Position; to: Position } | null>(null);
  const gen = useRef(0);

  const player = playerSide;
  const engine = otherSide(playerSide);

  const cur = states[states.length - 1];
  const playing = phase === 'playing' && !result;

  // Keep the sound module in sync with the settings toggle (LC-89).
  useEffect(() => { setSoundEnabled(settings.soundEnabled); }, [settings.soundEnabled]);

  const finish = (r: Result) => {
    gen.current++;
    sparringEngine.cancel();
    // Archive the finished game as PGN for the review view (LC-75), best-effort.
    let didArchive = false;
    try {
      const last = states[states.length - 1];
      if (last && last.moveHistory.length > 0) {
        const g = gameStateToPgnGame(last);
        savePlayedGame({ pgn: exportPgn(g), date: new Date().toISOString(), result: g.result });
        didArchive = true;
      }
    } catch { /* archive is best-effort */ }
    setArchived(didArchive);
    setResult(r);
    setPhase('over');
  };

  const settle = (hist: GameState[]) => {
    const end = detectTerminal(hist);
    if (!end) return;
    if (end.reason === 'mate') {
      finish(end.loser === player ? { title: msgs.resultLoseMate, tone: 'lose' } : { title: msgs.resultWinMate, tone: 'win' });
      return;
    }
    const title = end.reason === 'stalemate' ? msgs.resultDrawStalemate
      : end.reason === 'insufficient' ? msgs.resultDrawInsufficient
      : end.reason === 'repetition' ? msgs.resultDrawRepetition
      : msgs.resultDrawFifty;
    finish({ title, tone: 'draw' });
  };

  const startGame = (control: TimeControl) => {
    gen.current++;
    sparringEngine.cancel();
    setTc(control);
    setClock(initialClock(control));
    setStates([createInitialState()]);
    setSelected(null);
    setResult(null);
    setThinking(false);
    setArchived(false);
    setLastMove(null);
    setPhase('playing');
  };

  // The side to move burns real time; when a clock flags the game ends on time.
  useEffect(() => {
    if (!playing) return;
    const side: Side = cur.currentTurn;
    const id = window.setInterval(() => setClock(c => tick(c, side, 1000)), 1000);
    return () => window.clearInterval(id);
  }, [playing, cur.currentTurn]);

  useEffect(() => {
    if (!playing) return;
    const flagged = flaggedSide(clock);
    if (!flagged) return;
    finish(flagged === player ? { title: msgs.resultLoseFlag, tone: 'lose' } : { title: msgs.resultWinFlag, tone: 'win' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock, playing]);

  // Engine reply right after the move; the engine opens the game when the player is Black.
  useEffect(() => {
    if (!playing || cur.currentTurn !== engine) return;
    const g = gen.current;
    setThinking(true);
    const t = window.setTimeout(async () => {
      const uci = await sparringEngine.bestMove(toFen(cur), SPARRING_LEVELS[levelIdx]);
      if (g !== gen.current) return;
      setThinking(false);
      if (!uci) return;
      const from = fromUci(uci.slice(0, 2));
      const to = fromUci(uci.slice(2, 4));
      const wasCapture = !!cur.board[to.row][to.col];
      const next = executeMove(cur, from, to, uci[4] ? PROMO[uci[4]] : undefined);
      const hist = [...states, next];
      setStates(hist);
      setLastMove({ from, to });
      if (next.isCheck) playCheck();
      else if (wasCapture) playCapture();
      else playMove();
      setClock(c => applyIncrement(c, engine, tc));
      settle(hist);
    }, 250);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [states, playing]);

  const legalFrom = (from: Position): Position[] =>
    getLegalMoves(cur.board, from, cur.enPassantTarget, cur.whiteCanCastleKingside, cur.whiteCanCastleQueenside, cur.blackCanCastleKingside, cur.blackCanCastleQueenside);

  const play = (from: Position, to: Position): boolean => {
    if (!playing || cur.currentTurn !== player) return false;
    if (!legalFrom(from).some(t => same(t, to))) return false;
    const piece = cur.board[from.row][from.col];
    if (!piece) return false;
    const wasCapture = !!cur.board[to.row][to.col];
    const promo = piece.type === 'pawn' && to.row === 0 ? 'queen' : undefined;
    const next = executeMove(cur, from, to, promo);
    const hist = [...states, next];
    setStates(hist);
    setLastMove({ from, to });
    setClock(c => applyIncrement(c, player, tc));
    setSelected(null);
    if (next.isCheck) playCheck();
    else if (wasCapture) playCapture();
    else playMove();
    settle(hist);
    return true;
  };

  const onSquareClick = (pos: Position) => {
    if (!playing || cur.currentTurn !== player) return;
    const p = cur.board[pos.row][pos.col];
    if (selected) {
      if (same(selected, pos)) { setSelected(null); return; }
      if (p && p.color === player) { setSelected(pos); return; }
      if (!play(selected, pos)) setSelected(null);
      return;
    }
    if (p && p.color === player) setSelected(pos);
  };

  const leave = () => {
    if (phase === 'setup') { onExit(); return; }
    gen.current++;
    sparringEngine.cancel();
    setPhase('setup');
  };

  const fmt = (side: Side) => {
    const s = secondsLeft(clock, side);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  if (phase === 'setup') {
    return (
      <div className="board-page">
        <div className="board-main" style={{ textAlign: 'center', padding: 24 }}>
          <div className="board-head" style={{ width: '100%' }}>
            <button type="button" className="link-btn" onClick={leave}>{msgs.back}</button>
            <div className="bh-title"><strong>{msgs.badge}</strong></div>
            <span />
          </div>
          <p style={{ maxWidth: 540, margin: '20px auto', fontSize: 14, opacity: 0.85 }}>{msgs.intro}</p>
          <p style={{ fontSize: 15, fontWeight: 600 }}>{msgs.chooseSide}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', margin: '12px 0 20px' }}>
            {(['white', 'black'] as PieceColor[]).map(c => (
              <button key={c} type="button" className={`btn btn-sm${playerSide === c ? ' btn-primary' : ''}`} onClick={() => setPlayerSide(c)}>
                {c === 'white' ? msgs.playAsWhite : msgs.playAsBlack}
              </button>
            ))}
          </div>
          <p style={{ fontSize: 15, fontWeight: 600 }}>{msgs.chooseLevel}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', margin: '12px 0 20px' }}>
            {SPARRING_LEVELS.map((l, i) => (
              <button key={l.label} type="button" className={`btn btn-sm${levelIdx === i ? ' btn-primary' : ''}`} onClick={() => setLevelIdx(i)}>{l.label}</button>
            ))}
          </div>
          <p style={{ fontSize: 15, fontWeight: 600 }}>{msgs.chooseTime}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', margin: '12px 0 20px' }}>
            {TIME_CONTROLS.map(c => (
              <button key={c.id} type="button" className={`btn btn-sm${tc.id === c.id ? ' btn-primary' : ''}`} onClick={() => setTc(c)}>{c.id}</button>
            ))}
          </div>
          <button type="button" className="btn btn-primary" onClick={() => startGame(tc)}>{msgs.start}</button>
        </div>
      </div>
    );
  }

  const running = (side: Side) => playing && cur.currentTurn === side;
  const status = result ? result.title
    : thinking || cur.currentTurn !== player ? msgs.thinking
    : cur.isCheck ? msgs.check
    : msgs.yourMove;

  return (
    <div className="board-page">
      <div className="board-main" ref={fitRef}>
        <div className="board-head" style={{ width: boardSize }}>
          <button type="button" className="link-btn" onClick={leave}>{msgs.back}</button>
          <div className="bh-title"><strong>{msgs.badge}</strong><span>{tc.id}</span></div>
          <span className={`side-pill ${playerSide}`}>{msgs.you}</span>
        </div>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', width: boardSize, margin: '0 auto 10px' }}>
          {(['white', 'black'] as Side[]).map(side => (
            <div key={side} style={{ flex: 1, maxWidth: 200, padding: '8px 12px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.15)', textAlign: 'center', fontVariantNumeric: 'tabular-nums', background: running(side) ? 'rgba(80,160,255,0.18)' : 'transparent' }}>
              <div style={{ fontSize: 12, opacity: 0.75 }}>{side === playerSide ? msgs.you : msgs.engine}</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{fmt(side)}</div>
            </div>
          ))}
        </div>

        <div className="board-stage">
          <Board
            board={cur.board}
            selectedPos={selected}
            validMoves={selected ? legalFrom(selected) : []}
            lastMove={lastMove}
            checkSquare={cur.isCheck ? findKing(cur.board, cur.currentTurn) : null}
            isCheckmate={cur.isCheckmate}
            currentTurn={cur.currentTurn}
            onSquareClick={onSquareClick}
            onMove={(f, t) => { if (!play(f, t)) setSelected(null); }}
            canDrag={p => playing && cur.currentTurn === player && cur.board[p.row][p.col]?.color === player}
            boardSize={boardSize}
            onResize={n => setSetting('boardMax', n)}
            flipped={(playerSide === 'black') !== flipOverride}
          />
          {result && (
            <div className="board-result fade-in-up" role="dialog">
              <div className="br-icon">{result.tone === 'win' ? '✓' : result.tone === 'lose' ? '✕' : '■'}</div>
              <div className="br-title">{result.title}</div>
              <div className="br-actions">
                <button type="button" className="btn btn-primary" onClick={() => startGame(tc)} autoFocus>{msgs.playAgain}</button>
                {archived && (
                  <button type="button" className="btn" onClick={() => onNavigate('pgn-review')}>{msgs.toReview}</button>
                )}
                <button type="button" className="btn" onClick={() => setPhase('setup')}>{msgs.newGame}</button>
              </div>
            </div>
          )}
        </div>

        <div className="board-toolbar" style={{ width: boardSize }}>
          <span className={`turn-chip${thinking ? ' thinking' : ''}`}>{status}</span>
          <span className="tb-spacer" />
          <button type="button" className="btn btn-sm" onClick={() => setFlipOverride(f => !f)}>{msgs.flip}</button>
          {playing && (
            <>
              <span className="tb-spacer" />
              <button type="button" className="btn btn-sm" onClick={() => finish({ title: msgs.resultLoseResign, tone: 'lose' })}>
                {msgs.resign}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}