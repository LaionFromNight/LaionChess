// Builds public/openings/names.json from the Lichess chess-openings data set
// (CC0, https://github.com/lichess-org/chess-openings): five files a.tsv … e.tsv
// with the columns eco, name, pgn. Run it again to take over a newer version.
// Developer-facing output, so messages stay in code, untranslated.
//
// Run: npx tsx scripts/build-opening-names.ts <folder with the .tsv files>

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInitialState, executeMove } from '../src/chess/logic';
import { resolveSan } from '../src/chess/san';
import { LAST_NAMED_PLY } from '../src/openings/detectOpening';
import type { OpeningCatalog } from '../src/openings/openingCatalog';
import { positionKey } from '../src/openings/positionKey';

const source = process.argv[2];
if (!source) throw new Error('usage: npx tsx scripts/build-opening-names.ts <folder with a.tsv … e.tsv>');

const names: OpeningCatalog = {};
for (const volume of ['a', 'b', 'c', 'd', 'e']) {
  const rows = readFileSync(join(source, `${volume}.tsv`), 'utf8').trim().split('\n').slice(1);
  for (const row of rows) {
    const [eco, name, pgn] = row.split('\t');
    const sans = pgn.split(' ').filter((token) => !token.endsWith('.'));
    if (sans.length > LAST_NAMED_PLY) throw new Error(`${name}: longer than LAST_NAMED_PLY`);
    let state = createInitialState();
    for (const san of sans) {
      const move = resolveSan(state, san);
      if (!move) throw new Error(`${name}: ${san} is not legal`);
      state = executeMove(state, move.from, move.to, move.promotionPiece);
    }
    names[positionKey(state)] = [eco, name];
  }
}

const outDir = join(process.cwd(), 'public', 'openings');
mkdirSync(outDir, { recursive: true });
const lines = Object.entries(names).map(([key, entry]) => `${JSON.stringify(key)}:${JSON.stringify(entry)}`);
writeFileSync(join(outDir, 'names.json'), `{\n${lines.join(',\n')}\n}\n`);
console.log(`${lines.length} named positions`);
