// Every course line and master game must get the name of its opening, and the
// opening must lead back to the course that teaches it (node, tsx).
// Run: npx tsx scripts/opening-names-test.ts
import { readFileSync } from 'node:fs';
import { createInitialState, executeMove } from '../src/chess/logic';
import { resolveSan } from '../src/chess/san';
import { courseForOpening, type CourseName } from '../src/openings/courseForOpening';
import { detectOpening } from '../src/openings/detectOpening';
import { groupGamesByOpening } from '../src/openings/groupGames';
import type { OpeningCatalog } from '../src/openings/openingCatalog';

const readJson = <T>(path: string) => JSON.parse(readFileSync(`public/${path}`, 'utf8')) as T;
const catalog = readJson<OpeningCatalog>('openings/names.json');
const { courses } = readJson<{ courses: (CourseName & { file: string })[] }>('courses/manifest.json');

let failures = 0;
function check(name: string, problems: string[]) {
  console.log(`${problems.length === 0 ? 'PASS' : 'FAIL'}  ${name}${problems.length > 0 ? ` — ${problems.join('; ')}` : ''}`);
  if (problems.length > 0) failures++;
}

function nameOf(sans: string[]) {
  const states = [createInitialState()];
  for (const san of sans) {
    const state = states[states.length - 1];
    const move = resolveSan(state, san);
    if (!move) throw new Error(`${san} cannot be played in ${sans.join(' ')}`);
    states.push(executeMove(state, move.from, move.to, move.promotionPiece));
  }
  return detectOpening(catalog, states);
}

function expectNames(cases: Record<string, string | undefined>): string[] {
  return Object.entries(cases).flatMap(([moves, name]) => {
    const got = nameOf(moves.split(' '))?.name;
    return got === name ? [] : [`${moves}: ${got} instead of ${name}`];
  });
}

check('the last named position wins', expectNames({
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6': 'Sicilian Defense: Najdorf Variation',
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6': 'Sicilian Defense: Dragon Variation',
  'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7 Nbd2': 'Ruy Lopez: Closed, Breyer Defense, Zaitsev Hybrid',
}));
check('a transposition gets the same name', expectNames({
  'd4 Nf6 c4 e6 Nc3 Bb4': 'Nimzo-Indian Defense',
  'c4 Nf6 Nc3 e6 d4 Bb4': 'Nimzo-Indian Defense',
}));

const nameless: string[] = [];
const notTaught: string[] = [];
for (const course of courses) {
  const { lines } = readJson<{ lines: { id: string; plies: { san: string }[] }[] }>(`courses/${course.file}`);
  const names = lines.map((l) => nameOf(l.plies.map((p) => p.san)));
  nameless.push(...lines.filter((_, i) => !names[i]).map((l) => `${course.id}/${l.id}`));
  const back = names.filter((n) => n && courseForOpening(n.name, courses)?.id === course.id).length;
  if (back * 2 < lines.length) notTaught.push(`${course.id}: ${back} of ${lines.length} lines (${names.map((n) => n?.name).join(', ')})`);
}
check('every course line has a name', nameless);
check('at least half of the lines of a course lead back to it', notTaught);

const { players } = readJson<{ players: { games: { id: string; title: string; pgn: string }[] }[] }>('games/master-games.json');
const games = [...new Map(players.flatMap((p) => p.games).map((g) => [g.id, g])).values()];
const groups = groupGamesByOpening(games, catalog, courses, 'Other');
for (const g of groups) console.log(`      ${g.games.length}× ${g.name} (${g.eco}) → ${g.courseId ?? 'no course'}`);
check('every master game is in one group with a name', [
  ...(groups.reduce((n, g) => n + g.games.length, 0) === games.length ? [] : ['a game is missing']),
  ...groups.filter((g) => g.name === 'Other').flatMap((g) => g.games.map((x) => x.title)),
]);

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
