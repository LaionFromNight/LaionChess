// LC-100 master-game library — players → games → interactive review.
// The review replays a real game (useGameReview: the same machinery as
// PgnReview) with chess.com-style severity marks and
// accuracy, plus LaionChess-original coach notes at curated key moments
// (public/games/master-games.json). Pure data-driven view; strings in locale.
import { useEffect, useState } from 'react';
import { findKing } from '../chess/logic';
import { moveNumberLabel } from '../chess/moveNumber';
import { useGameReview } from '../review/useGameReview';
import Board from '../components/Board';
import { useBoardKeys, useFitBoardSize } from '../board/useBoardLayout';
import { useSettings } from '../settings/useSettings';
import msgs from '../locales/masterGames/en.json';

interface MasterNote { ply: number; note: string }
interface MasterGame {
  id: string; title: string; white: string; black: string; event: string; date: string;
  result: string; source: string; intro: string; pgn: string; notes: MasterNote[];
}
interface MasterPlayer { id: string; name: string; country: string; blurb: string; games: MasterGame[] }

type Stage =
  | { kind: 'library' }
  | { kind: 'games'; player: MasterPlayer }
  | { kind: 'review'; player: MasterPlayer; game: MasterGame };

const SEV_ICON: Record<string, string> = { blunder: '⚠', mistake: '!', inaccuracy: '?', good: '!', brilliant: '!!' };
const SEV_COLOR: Record<string, string> = { blunder: 'var(--bad)', mistake: 'var(--warn)', inaccuracy: 'var(--warn)', good: 'var(--ok)', brilliant: 'var(--accent)' };
const SEV_NAME: Record<string, string> = { blunder: msgs.sevBlunder, mistake: msgs.sevMistake, inaccuracy: msgs.sevInaccuracy, good: msgs.sevGood, brilliant: msgs.sevBrilliant };
/** PGN dates mark unknown parts with `??`: `1972.??.??` → `1972`. */
const fmtDate = (date: string) => date.replace(/\.\?\?/g, '');
const fmtPct = (v: number | null) => (v == null ? '—' : `${Math.round(v)}%`);

export default function MasterGamesView() {
  const { settings, setSetting } = useSettings();
  const [players, setPlayers] = useState<MasterPlayer[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState<Stage>({ kind: 'library' });
  const { review, error, progress, load, reset } = useGameReview();
  /** Viewed position; null = the last one. */
  const [viewIdx, setViewIdx] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('games/master-games.json');
        if (!res.ok) throw new Error('fetch failed');
        const data = await res.json();
        if (!cancelled) setPlayers(data.players ?? []);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Review the opened game with the app's engine machinery (same as PgnReview).
  useEffect(() => {
    if (stage.kind !== 'review') { reset(); return; }
    setViewIdx(null); setFlipped(false);
    load(stage.game.pgn);
  }, [stage, load, reset]);

  const states = review?.states ?? [];
  const lastIdx = Math.max(0, states.length - 1);
  const idx = Math.min(viewIdx ?? lastIdx, lastIdx);

  const { ref: fitRef, size: boardSize } = useFitBoardSize(settings.boardMax, { reserveHeight: 260 });
  useBoardKeys({
    prev: () => setViewIdx(Math.max(0, idx - 1)),
    next: () => setViewIdx(Math.min(lastIdx, idx + 1)),
    first: () => setViewIdx(0),
    last: () => setViewIdx(lastIdx),
    flip: () => setFlipped(f => !f),
  }, stage.kind === 'review');

  if (failed) {
    return (
      <main className="catalog-view">
        <div className="empty-state">{msgs.loadFailed}</div>
      </main>
    );
  }
  if (!players) {
    return (
      <main className="catalog-view">
        <div className="empty-state">{msgs.loading}</div>
      </main>
    );
  }

  // ── library ────────────────────────────────────────────────────────────────
  if (stage.kind === 'library') {
    return (
      <main className="catalog-view">
        <div className="page-head">
          <div>
            <span className="eyebrow">{msgs.eyebrow}</span>
            <h1>{msgs.heading}</h1>
            <p className="lead">{msgs.lead}</p>
          </div>
        </div>
        <div className="course-grid">
          {players.map(p => (
            <button key={p.id} type="button" className="course-card" onClick={() => setStage({ kind: 'games', player: p })}>
              <div className="mini" style={{ background: 'var(--accent-soft)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30 }}>♛</div>
              <div className="body">
                <div className="ttl">
                  <h3>{p.name}</h3>
                  <span className="side-pill">{p.country}</span>
                </div>
                <p className="desc">{p.blurb}</p>
                <div className="foot">
                  <span className="muted">{p.games.length} {msgs.gamesWord}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </main>
    );
  }

  // ── game list ──────────────────────────────────────────────────────────────
  if (stage.kind === 'games') {
    const p = stage.player;
    return (
      <main className="catalog-view">
        <div className="page-head">
          <div>
            <span className="eyebrow">{msgs.eyebrow}</span>
            <h1>{p.name}</h1>
            <p className="lead">{p.blurb}</p>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => setStage({ kind: 'library' })}>{msgs.backToLibrary}</button>
        </div>
        <div className="panel">
          {p.games.length === 0 && <div className="empty-state">{msgs.noGames}</div>}
          {p.games.map(g => (
            <button key={g.id} type="button" className="line-row" onClick={() => setStage({ kind: 'review', player: p, game: g })}>
              <span className="ttl">{g.title}</span>
              <span className="muted">{g.white} – {g.black} · {g.event} {g.date.slice(0, 4)} · {g.result}</span>
            </button>
          ))}
        </div>
      </main>
    );
  }

  // ── review ─────────────────────────────────────────────────────────────────
  const { player, game } = stage;
  const cur = states[idx];
  const played = review?.reviewed[idx - 1];
  const lastMove = played?.from && played.to ? { from: played.from, to: played.to } : null;
  const marked = (review?.reviewed ?? []).filter(r => r.severity);
  const activeNote = game.notes.find(n => n.ply === idx) ?? null;

  return (
    <main className="board-page">
      <div className="board-main" ref={fitRef}>
        <div className="board-stage">
          {cur && (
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
          )}
          {error && <div className="empty-state">{msgs.analysisFailed}</div>}
        </div>
        {states.length > 0 && (
          <div className="board-toolbar">
            <span className="tb-nav">
              <button type="button" className="btn btn-sm" onClick={() => setViewIdx(0)} title={msgs.navFirst} aria-label={msgs.navFirst}>⏮</button>
              <button type="button" className="btn btn-sm" onClick={() => setViewIdx(Math.max(0, idx - 1))} title={msgs.navPrev} aria-label={msgs.navPrev}>◀</button>
              <button type="button" className="btn btn-sm" onClick={() => setViewIdx(Math.min(lastIdx, idx + 1))} title={msgs.navNext} aria-label={msgs.navNext}>▶</button>
              <button type="button" className="btn btn-sm" onClick={() => setViewIdx(lastIdx)} title={msgs.navLast} aria-label={msgs.navLast}>⏭</button>
            </span>
            <span className="muted">{idx + 1}/{states.length}</span>
            <span className="tb-spacer" />
            <button type="button" className="btn btn-sm" onClick={() => setFlipped(f => !f)}>{msgs.flip}</button>
            <button type="button" className="btn btn-sm" onClick={() => setStage({ kind: 'games', player })}>{msgs.backToGames}</button>
          </div>
        )}
      </div>
      <aside className="panel master-panel">
        <h3>{game.title}</h3>
        <p className="muted">{game.white} – {game.black} · {game.event} · {fmtDate(game.date)} · {game.result}</p>
        <p className="desc">{game.intro}</p>

        {game.notes.length > 0 && (
          <>
            <h4>{msgs.curatedNotes}</h4>
            {game.notes.map(n => (
              <button key={n.ply} type="button" className="line-row" onClick={() => setViewIdx(Math.min(n.ply, lastIdx))}>
                <span className="ttl" style={n.ply === idx ? { color: 'var(--accent)' } : undefined}>{states[n.ply - 1] && `${msgs.moveWord} ${moveNumberLabel(states[n.ply - 1])}`}</span>
                <span className="muted">{n.note}</span>
              </button>
            ))}
          </>
        )}
        {activeNote && <p className="desc" style={{ color: 'var(--accent)' }}>{activeNote.note}</p>}

        {review && (
          <>
            <h4>{msgs.analysis}</h4>
            {progress && (
              <p className="muted">{msgs.analysing} {msgs.progress.replace('{done}', String(progress.done)).replace('{total}', String(progress.total))}</p>
            )}
            <p className="muted">
              {msgs.accuracyWhite}: {fmtPct(review.summary.accuracyWhitePct)} · {msgs.accuracyBlack}: {fmtPct(review.summary.accuracyBlackPct)}
            </p>
            <p className="muted">
              {msgs.blunders}: {review.summary.blunders} · {msgs.mistakes}: {review.summary.mistakes} · {msgs.inaccuracies}: {review.summary.inaccuracies} · {msgs.goodMoves}: {review.summary.goodMoves} · {msgs.brilliantMoves}: {review.summary.brilliantMoves}
            </p>
            {marked.length > 0 && (
              <div>
                {marked.map(r => (
                  <button key={r.ply} type="button" className="line-row" onClick={() => setViewIdx(Math.min(r.ply + 1, lastIdx))}>
                    <span className="ttl" style={{ color: SEV_COLOR[r.severity ?? 'good'] }}>{SEV_ICON[r.severity ?? 'good']} {moveNumberLabel(states[r.ply])} {r.san}</span>
                    <span className="muted">{SEV_NAME[r.severity ?? 'good']}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        <p className="muted" style={{ fontSize: 11 }}>{msgs.sourceLabel}: {game.source}</p>
      </aside>
    </main>
  );
}