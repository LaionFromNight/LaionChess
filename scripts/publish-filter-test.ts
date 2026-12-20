// M1.3 publish filter test (node, tsx). Run: npx tsx scripts/publish-filter-test.ts
import { INTERNAL_COURSE_IDS, isPublished } from '../src/courses/publishFilter';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const formerLevy = ['scotch-game', 'caro-kann', 'vienna-game', 'english-opening', 'trompowsky-attack', 'scandinavian', 'dutch-defense'];
check('former levy-direct ids published', formerLevy.every(id => isPublished(id)));
check('internal set empty (harvest-only filter)', INTERNAL_COURSE_IDS.size === 0);
const neutral = ['kings-gambit', 'four-knights', 'london-system', 'sicilian-najdorf', 'lion-defense'];
check('neutral courses published', neutral.every(id => isPublished(id)));
check('predicate stable across calls', formerLevy.concat(neutral).every(id => isPublished(id) === isPublished(id)));
check('unknown id published (fail-open)', isPublished('some-future-course'));

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);