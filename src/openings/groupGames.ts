// Groups master games by opening family. The opening comes from the moves; the
// game's own Opening/ECO header is the fallback.

import { parsePgn } from '../chess/pgn';
import { replayGame } from '../review/replayGame';
import { courseForOpening, type CourseName } from './courseForOpening';
import { detectOpening, LAST_NAMED_PLY } from './detectOpening';
import { familyOf, type OpeningCatalog } from './openingCatalog';

export interface OpeningGroup<G> {
  name: string;
  /** ECO codes of the games, e.g. "B90" or "B22–B92". */
  eco: string;
  games: G[];
  /** The course that teaches most of these games. */
  courseId: string | null;
}

interface Named { family: string; name: string; eco: string }

function nameGame(pgn: string, catalog: OpeningCatalog): Named | null {
  const game = parsePgn(pgn).games[0];
  if (!game) return null;
  const { states } = replayGame({ ...game, moves: game.moves.slice(0, LAST_NAMED_PLY) });
  const opening = detectOpening(catalog, states);
  if (opening) return opening;
  const { Opening, ECO } = game.tags;
  const name = Opening ?? (ECO ? `ECO ${ECO}` : null);
  return name ? { family: familyOf(name), name, eco: ECO ?? '' } : null;
}

function mostCommon(values: string[]): string | null {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function ecoRange(codes: string[]): string {
  const sorted = [...new Set(codes.filter(Boolean))].sort();
  return sorted.length > 1 ? `${sorted[0]}–${sorted[sorted.length - 1]}` : sorted[0] ?? '';
}

/** Largest group first, then by name. Games without a name go to `otherName`. */
export function groupGamesByOpening<G extends { pgn: string }>(
  games: G[], catalog: OpeningCatalog, courses: CourseName[], otherName: string,
): OpeningGroup<G>[] {
  const groups = new Map<string, { games: G[]; named: Named[] }>();
  for (const game of games) {
    const named = nameGame(game.pgn, catalog);
    const family = named?.family ?? otherName;
    const group = groups.get(family) ?? { games: [], named: [] };
    group.games.push(game);
    if (named) group.named.push(named);
    groups.set(family, group);
  }
  return [...groups].map(([name, g]) => ({
    name,
    games: g.games,
    eco: ecoRange(g.named.map((n) => n.eco)),
    courseId: mostCommon(g.named.flatMap((n) => courseForOpening(n.name, courses)?.id ?? [])),
  })).sort((a, b) => b.games.length - a.games.length || a.name.localeCompare(b.name));
}
