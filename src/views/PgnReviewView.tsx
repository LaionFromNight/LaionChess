import { useEffect, useRef, useState } from 'react';
import type { GameState, Move, PieceType } from '../chess/types';
import { parsePgn } from '../chess/pgn';
import { findKing } from '../chess/logic';
import { analyseGame } from '../review/replayGame';
import { evaluateBatch, type EvalProgress } from '../review/engineEvals';
import { evaluateFen } from '../review/engineClient';
import { detectOpening } from '../openings/detectOpening';
import { toFen } from '../chess/fen';
import { moveToSan } from '../chess/san';
import { SPARRING_LEVELS, sparringEngine } from '../board/sparringEngine';
import { loadPlayedGames } from '../review/playedGamesState';
import type { ReviewedPly, ReviewSummary } from '../review/reviewAnalysis';
import Board from '../components/Board';
import { useBoardKeys, useFitBoardSize } from '../board/useBoardLayout';
import { useSettings } from '../settings/useSettings';
import msgs from '../locales/pgnReview/en.json';

interface Props { onNavigate: (view: string) => void }

const SEV_NAME: Record<string, string> = { blunder: msgs.sevBlunder, mistake: msgs.sevMistake, inaccuracy: msgs.sevInaccuracy, good: msgs.sevGood, brilliant: msgs.sevBrilliant };
// LC-94: severity colours derive from the theme variables (mistake and
// inaccuracy share amber — the icons and the names tell them apart).
const SEV_COLOR: Record<string, string> = { blunder: 'var(--bad)', mistake: 'var(--warn)', inaccuracy: 'var(--warn)', good: 'var(--ok)', brilliant: 'var(--accent)' };
const SEV_ICON: Record<string, string> = { blunder: '⚠', mistake: '!', inaccuracy: '?', good: '!', brilliant: '!!' };
const PROMO: Record<string, PieceType> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };

const fmtEval = (cp: number | null) => (cp === null ? '—' : `${cp > 0 ? '+' : ''}${(cp / 100).toFixed(1)}`);

export default function PgnReviewView({ onNavigate }: Props) {
  const { settings, setSetting } = useSettings();
  const { ref: fitRef, size: boardSize } = useFitBoardSize(settings.boardMax, { reserveHeight: 260 });
  const [pgnText, setPgnText] = useState('');
  const [reviewed, setReviewed] = useState<ReviewedPly[] | null>(null);
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [states, setStates] = useState<GameState[]>([]);
  const [viewIdx, setViewIdx] = useState<number | null>(null);
  const [error, setError] = useState<'noGame' | 'invalidMove' | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const [progress, setProgress] = useState<EvalProgress | null>(null);
  const [suggestions, setSuggestions] = useState<Record<number, string>>({});
  const [saved] = useState(() => loadPlayedGames());
  const runIdRef = useRef(0);
  const [flipped, setFlipped] = useState(false);

  // Unmounting invalidates a running analysis so it cannot set state afterwards.
  useEffect(() => () => { runIdRef.current += 1; }, []);

  const cur = states.length > 0 ? states[Math.min(viewIdx ?? states.length - 1, states.length - 1)] : null;
  const opening = reviewed ? detectOpening(reviewed.map((p) => p.san)) : null;
  // Last-move highlight (LC-85): the move that led to the viewed position.
  const prevPly = viewIdx !== null && viewIdx > 0 && reviewed ? reviewed[viewIdx - 1] : null;
  const lastMove = prevPly?.from && prevPly?.to ? { from: prevPly.from, to: prevPly.to } : null;

  // Keyboard navigation (LC-94): ←/→ step through positions, Home/End jump to
  // the ends, F flips — the same keys as the analysis, sparring and trainer.
  const step = (delta: number) => setViewIdx((i) => {
    const total = states.length;
    const at = Math.min(i ?? total - 1, total - 1);
    return Math.max(0, Math.min(total - 1, at + delta));
  });
  useBoardKeys({
    prev: () => step(-1),
    next: () => step(1),
    first: () => setViewIdx(0),
    last: () => setViewIdx(states.length - 1),
    flip: () => setFlipped((f) => !f),
  }, !!reviewed);

  // Engine suggestions for blunders (LC-84): the best move for the position
  // before each blunder, as SAN. Sequential — the sparring engine has a single
  // worker and concurrent bestMove calls cancel each other.
  const fetchSuggestions = async (reviewedPly: ReviewedPly[], gameStates: GameState[], runId: number) => {
    const blunders = reviewedPly.filter((p) => p.severity === 'blunder');
    if (blunders.length === 0) return;
    const acc: Record<number, string> = {};
    for (const p of blunders) {
      const st = gameStates[p.ply]; // position before the blunder
      if (!st) continue;
      const uci = await sparringEngine.bestMove(toFen(st), SPARRING_LEVELS[3]);
      if (runIdRef.current !== runId) return; // superseded or unmounted
      if (!uci) continue;
      const from = { col: uci.charCodeAt(0) - 97, row: 8 - Number(uci[1]) };
      const piece = st.board[from.row][from.col];
      if (!piece) continue;
      const move: Move = {
        from,
        to: { col: uci.charCodeAt(2) - 97, row: 8 - Number(uci[3]) },
        promotion: uci[4] ? PROMO[uci[4]] : undefined,
        piece,
      };
      const san = moveToSan(st, move);
      if (san) acc[p.ply] = san;
      setSuggestions({ ...acc }); // incremental — each suggestion shows as it lands
    }
  };

  const load = async (text: string) => {
    const game = parsePgn(text).games[0];
    if (!game || game.moves.length === 0) {
      runIdRef.current += 1; // a running analysis is superseded
      setAnalysing(false);
      setSuggestions({});
      setReviewed(null); setSummary(null); setStates([]); setError('noGame'); return;
    }
    const runId = ++runIdRef.current; // any earlier analysis is now cancelled
    setError(null);
    setAnalysing(true);
    setProgress(null);
    setSuggestions({});
    const a = await analyseGame(game, (fens) =>
      evaluateBatch(fens, evaluateFen, {
        onProgress: (p) => { if (runIdRef.current === runId) setProgress(p); },
        isCancelled: () => runIdRef.current !== runId,
      }).then((r) => r.evals));
    if (runIdRef.current !== runId) return; // superseded or unmounted
    setAnalysing(false);
    setProgress(null);
    if (!a) { setReviewed(null); setSummary(null); setStates([]); setError('invalidMove'); return; }
    setReviewed(a.reviewed); setSummary(a.summary); setStates(a.states); setViewIdx(a.states.length - 1);
    void fetchSuggestions(a.reviewed, a.states, runId);
  };

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: 20 }}>
      <h1 style={{ margin: '4px 0' }}>{msgs.title}</h1>
      <p style={{ marginTop: 0, opacity: 0.75 }}>{msgs.subtitle}</p>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'stretch', marginBottom: 10 }}>
        <textarea
          value={pgnText}
          onChange={(e) => setPgnText(e.target.value)}
          rows={3}
          placeholder={msgs.paste}
          style={{ flex: 1, minWidth: 260, padding: 8, borderRadius: 8, border: '1px solid var(--line-2)', background: 'var(--bg-2)', color: 'inherit', font: 'inherit' }}
        />
        <button type="button" className="btn btn-primary" disabled={analysing} onClick={() => void load(pgnText)}>{msgs.load}</button>
      </div>

      {analysing && (
        <div style={{ margin: '0 0 12px' }}>
          <p style={{ margin: '0 0 6px', opacity: 0.8 }}>
            {msgs.analysing}
            {progress && ` ${msgs.progress.replace('{done}', String(progress.done)).replace('{total}', String(progress.total))}`}
          </p>
          <div style={{ height: 6, borderRadius: 3, background: 'var(--surface-3)', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: progress && progress.total > 0 ? `${Math.round((progress.done / progress.total) * 100)}%` : '0%',
                background: 'var(--accent)',
                transition: 'width 0.2s',
              }}
            />
          </div>
        </div>
      )}

      {saved.length > 0 ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
          <span style={{ opacity: 0.7 }}>{msgs.saved}:</span>
          {saved.map((g, i) => (
            <button key={i} type="button" className="btn btn-sm" onClick={() => void load(g.pgn)}>
              {g.date.slice(0, 10)} · {g.result}
            </button>
          ))}
        </div>
      ) : (
        <p style={{ opacity: 0.6, fontSize: 13, marginBottom: 12 }}>{msgs.noSaved}</p>
      )}

      {error && <p style={{ color: SEV_COLOR.blunder }}>{error === 'noGame' ? msgs.errorNoGame : msgs.errorMove}</p>}

      {cur && reviewed && summary && (
        <div className="board-page">
          <div className="board-main" ref={fitRef}>
            <div className="board-stage">
            <Board
              board={cur.board}
              selectedPos={null}
              validMoves={[]}
              lastMove={lastMove}
              checkSquare={cur.isCheck ? findKing(cur.board, cur.currentTurn) : null}
              isCheckmate={cur.isCheckmate}
              currentTurn={cur.currentTurn}
              onSquareClick={() => {}}
              onMove={() => {}}
              canDrag={() => false}
              boardSize={boardSize}
              onResize={n => setSetting('boardMax', n)}
              flipped={flipped}
            />
            </div>
            <div className="board-toolbar">
              <span className="tb-nav">
                <button type="button" className="btn btn-sm" onClick={() => setViewIdx(0)} title={msgs.navFirst} aria-label={msgs.navFirst}>⏮</button>
                <button type="button" className="btn btn-sm" onClick={() => step(-1)} title={msgs.navPrev} aria-label={msgs.navPrev}>◀</button>
                <button type="button" className="btn btn-sm" onClick={() => step(1)} title={msgs.navNext} aria-label={msgs.navNext}>▶</button>
                <button type="button" className="btn btn-sm" onClick={() => setViewIdx(states.length - 1)} title={msgs.navLast} aria-label={msgs.navLast}>⏭</button>
              </span>
              <span className="tb-spacer" />
              <span className="tb-count">{(viewIdx ?? states.length - 1) + 1}/{states.length}</span>
              <button type="button" className="btn btn-sm" onClick={() => setFlipped((f) => !f)} title={msgs.navFlip} aria-label={msgs.navFlip}>⇅</button>
            </div>
          </div>

          <div className="panel">
            <h3 style={{ margin: '0 0 8px' }}>{msgs.summary}</h3>
            <p style={{ marginTop: 0 }}>
              {msgs.clean}: <strong>{summary.cleanPct}%</strong>
              {summary.accuracyPct !== null && <>{' · '}{msgs.accuracy}: <strong>{summary.accuracyPct}%</strong></>}
              {summary.accuracyWhitePct !== null && <>{' · '}{msgs.accuracyWhite} <strong>{summary.accuracyWhitePct}%</strong></>}
              {summary.accuracyBlackPct !== null && <>{' · '}{msgs.accuracyBlack} <strong>{summary.accuracyBlackPct}%</strong></>}
              {' · '}{msgs.blunders}:{' '}
              <strong style={{ color: SEV_COLOR.blunder }}>{summary.blunders}</strong> · {msgs.mistakes}:{' '}
              <strong style={{ color: SEV_COLOR.mistake }}>{summary.mistakes}</strong> · {msgs.inaccuracies}:{' '}
              <strong style={{ color: SEV_COLOR.inaccuracy }}>{summary.inaccuracies}</strong>
              {summary.goodMoves > 0 && <>{' · '}{msgs.goodMoves}: <strong style={{ color: SEV_COLOR.good }}>{summary.goodMoves}</strong></>}
              {summary.brilliantMoves > 0 && <>{' · '}{msgs.brilliantMoves}: <strong style={{ color: SEV_COLOR.brilliant }}>{summary.brilliantMoves}</strong></>}
            </p>
            {opening && (
              <p>
                {msgs.opening}: <strong>{opening.name} ({opening.eco})</strong>{' · '}
                <button type="button" className="btn btn-sm" onClick={() => onNavigate('openings')}>{msgs.toOpenings}</button>
              </p>
            )}
            {summary.keyMoments.length > 0 && (
              <p>
                {msgs.keyMoments}:{' '}
                {summary.keyMoments.map((k) => (
                  <span key={k} style={{ whiteSpace: 'nowrap', marginRight: 10 }}>
                    <button type="button" className="btn btn-sm" style={{ color: SEV_COLOR.blunder }} onClick={() => setViewIdx(k + 1)}>
                      #{k + 1}
                    </button>
                    {suggestions[k] && <span style={{ opacity: 0.85 }}> {msgs.bestWas.replace('{san}', suggestions[k])}</span>}
                  </span>
                ))}
              </p>
            )}

            <h3 style={{ margin: '14px 0 6px' }}>{msgs.moves}</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 4 }}>
              {reviewed.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setViewIdx(i + 1)}
                  style={{
                    textAlign: 'left',
                    borderColor: p.severity ? SEV_COLOR[p.severity] : undefined,
                    background: viewIdx === i + 1 ? 'var(--accent-soft)' : undefined,
                  }}
                >
                  {Math.floor(i / 2) + 1}{p.color === 'w' ? '.' : '…'} {p.san}
                  <span style={{ opacity: 0.75, marginLeft: 6 }}>{fmtEval(p.evalAfter)}</span>
                  {p.severity && (
                    <span title={SEV_NAME[p.severity]} style={{ color: SEV_COLOR[p.severity], marginLeft: 4 }}>{SEV_ICON[p.severity]}</span>
                  )}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate('daily-puzzle')}>{msgs.toThemes}</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate('learning-path')}>{msgs.toPath}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}