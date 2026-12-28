// LC-105 opening explorer — openings → the master games played with them.
// Groups the master library (public/games/master-games.json) by opening:
// detectOpening over each game's PGN moves, with the game's own Opening/ECO
// header as a fallback. Pure data-driven view; strings in locale.
import { useEffect, useMemo, useState } from 'react';
import { parsePgn } from '../chess/pgn';
import { detectOpening } from '../openings/detectOpening';
import msgs from '../locales/explorer/en.json';

interface MasterNote { ply: number; note: string }
interface MasterGame {
  id: string; title: string; white: string; black: string; event: string; date: string;
  result: string; source: string; intro: string; pgn: string; notes: MasterNote[];
}
interface MasterPlayer { id: string; name: string; country: string; blurb: string; games: MasterGame[] }

interface OpeningGroup { key: string; name: string; eco: string; games: MasterGame[] }

// LC-115 bridge — explorer groups link to matching opening courses.
interface CourseEntry { id: string; name: string }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const STOP = new Set(['defense', 'defence', 'opening', 'variation', 'game', 'system', 'attack']);

// Match an explorer group name to a course: exact name, containment, then
// distinctive-token overlap (e.g. "Najdorf Variation" → "Sicilian Najdorf").
function findCourse(groupName: string, courses: CourseEntry[]): CourseEntry | undefined {
  const g = norm(groupName);
  if (!g) return undefined;
  let hit = courses.find(c => norm(c.name) === g);
  if (hit) return hit;
  hit = courses.find(c => { const n = norm(c.name); return n.includes(g) || g.includes(n); });
  if (hit) return hit;
  const tokens = g.split(' ').filter(t => t.length > 3 && !STOP.has(t));
  if (tokens.length) {
    hit = courses.find(c => { const ct = norm(c.name).split(' '); return tokens.some(t => ct.includes(t)); });
  }
  return hit;
}

type Stage = { kind: 'openings' } | { kind: 'games'; group: OpeningGroup };

export default function OpeningExplorerView({ onTrain }: { onTrain?: (courseId: string) => void }) {
  const [players, setPlayers] = useState<MasterPlayer[] | null>(null);
  const [courses, setCourses] = useState<CourseEntry[] | null>(null);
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
      try {
        const res = await fetch('courses/manifest.json');
        if (res.ok) {
          const data = await res.json();
          const entries = (data.courses ?? []).map((c: { id: string; name: string }) => ({ id: c.id, name: c.name }));
          if (!cancelled) setCourses(entries);
        }
      } catch { /* courses are optional — the bridge just stays hidden */ }
    })();
    return () => { cancelled = true; };
  }, []);

  // Group the (de-duplicated) library by opening: detectOpening first, then the
  // game's Opening/ECO header, then "Other". Sorted by game count, then name.
  const groups = useMemo<OpeningGroup[]>(() => {
    if (!players) return [];
    const seen = new Set<string>();
    const games: MasterGame[] = [];
    for (const p of players) for (const g of p.games) {
      if (!seen.has(g.id)) { seen.add(g.id); games.push(g); }
    }
    const map = new Map<string, OpeningGroup>();
    for (const g of games) {
      let sans: string[] = [];
      try { sans = parsePgn(g.pgn).games[0]?.moves.map((m) => m.san) ?? []; } catch { sans = []; }
      const o = detectOpening(sans);
      const headers: Record<string, string> = {};
      for (const m of g.pgn.matchAll(/\[(\w+) "([^"]*)"\]/g)) headers[m[1]] = m[2];
      let key: string, name: string, eco: string;
      if (o) { key = o.name; name = o.name; eco = o.eco; }
      else if (headers.Opening) { key = headers.Opening; name = headers.Opening; eco = headers.ECO ?? ''; }
      else if (headers.ECO) { key = `ECO ${headers.ECO}`; name = `ECO ${headers.ECO}`; eco = headers.ECO; }
      else { key = msgs.other; name = msgs.other; eco = ''; }
      if (!map.has(key)) map.set(key, { key, name, eco, games: [] });
      map.get(key)!.games.push(g);
    }
    return [...map.values()].sort(
      (a, b) => b.games.length - a.games.length || a.name.localeCompare(b.name),
    );
  }, [players]);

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
            const course = findCourse(gr.name, courses ?? []);
            return (
              <div key={gr.key} className="course-card with-action">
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
                    {course && onTrain && (
                      <button
                        className="btn btn-sm bridge-btn"
                        type="button"
                        onClick={() => onTrain(course.id)}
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