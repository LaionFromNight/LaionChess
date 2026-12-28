// LC-105 opening explorer — openings → the master games played with them.
// The grouping lives in src/openings/groupGames.ts; strings in locale.
import { useEffect, useMemo, useState } from 'react';
import type { CourseName } from '../openings/courseForOpening';
import { groupGamesByOpening, type OpeningGroup } from '../openings/groupGames';
import { useOpeningCatalog } from '../openings/useOpeningCatalog';
import msgs from '../locales/explorer/en.json';

interface MasterNote { ply: number; note: string }
interface MasterGame {
  id: string; title: string; white: string; black: string; event: string; date: string;
  result: string; source: string; intro: string; pgn: string; notes: MasterNote[];
}
interface MasterPlayer { id: string; name: string; country: string; blurb: string; games: MasterGame[] }

type Stage = { kind: 'openings' } | { kind: 'games'; group: OpeningGroup<MasterGame> };

interface Props {
  /** The published courses; a group links to the one that teaches it. */
  courses: CourseName[];
  onTrain?: (courseId: string) => void;
}

export default function OpeningExplorerView({ courses, onTrain }: Props) {
  const catalog = useOpeningCatalog();
  const [players, setPlayers] = useState<MasterPlayer[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState<Stage>({ kind: 'openings' });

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

  // A game can belong to two players of the library; list it once.
  const groups = useMemo(() => {
    if (!players || !catalog) return null;
    const games = [...new Map(players.flatMap((p) => p.games).map((g) => [g.id, g])).values()];
    return groupGamesByOpening(games, catalog, courses, msgs.other);
  }, [players, catalog, courses]);

  if (failed) {
    return (
      <main className="catalog-view">
        <div className="empty-state">{msgs.loadFailed}</div>
      </main>
    );
  }
  if (!groups) {
    return (
      <main className="catalog-view">
        <div className="empty-state">{msgs.loading}</div>
      </main>
    );
  }

  // ── opening list ─────────────────────────────────────────────────────────────
  if (stage.kind === 'openings') {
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
          {groups.map(gr => {
            const { courseId } = gr;
            return (
              <div key={gr.name} className="course-card with-action">
                <div className="mini" style={{ background: 'var(--accent-soft)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30 }}>♟</div>
                <div className="body">
                  <div className="ttl">
                    <h3>
                      <button type="button" className="card-open" onClick={() => setStage({ kind: 'games', group: gr })}>{gr.name}</button>
                    </h3>
                    {gr.eco && <span className="side-pill">{gr.eco}</span>}
                  </div>
                  <div className="foot">
                    <span className="muted">{gr.games.length} {msgs.gamesWord}</span>
                    {courseId && onTrain && (
                      <button
                        className="btn btn-sm bridge-btn"
                        type="button"
                        onClick={() => onTrain(courseId)}
                      >
                        {msgs.train} →
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    );
  }

  // ── games for the selected opening ───────────────────────────────────────────
  const gr = stage.group;
  return (
    <main className="catalog-view">
      <div className="page-head">
        <div>
          <span className="eyebrow">{msgs.eyebrow}</span>
          <h1>{gr.name}</h1>
          <p className="lead">{gr.games.length} {msgs.gameCount}{gr.eco ? ` · ${gr.eco}` : ''}</p>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => setStage({ kind: 'openings' })}>{msgs.backToOpenings}</button>
      </div>
      <div className="panel">
        {gr.games.length === 0 && <div className="empty-state">{msgs.noGames}</div>}
        {gr.games.map(g => (
          <div key={g.id} className="line-row">
            <span className="ttl">{g.title}</span>
            <span className="muted">{g.white} – {g.black} · {g.event} {g.date.slice(0, 4)} · {g.result}</span>
          </div>
        ))}
      </div>
    </main>
  );
}