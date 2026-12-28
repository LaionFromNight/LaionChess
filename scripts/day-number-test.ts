// Calendar days, the daily puzzle and the quiz streak (node, tsx).
// Run: npx tsx scripts/day-number-test.ts
process.env.TZ = 'Europe/Warsaw'; // a zone with a clock change

import { dayNumber, fromUtcDayOfYear } from '../src/calendar/dayNumber';
import { loadPuzzles, dailyPuzzle } from '../src/puzzles/puzzlePool';
import { recordResult } from '../src/quiz/quizEngine';

let failures = 0;
function check(name: string, ok: boolean, detail: unknown = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const at = (dayOffset: number, hour: number, minute = 0) => new Date(2026, 0, 1 + dayOffset, hour, minute);
let wrongDays = 0;
for (let d = 0; d < 800; d++) {
  const n = dayNumber(at(d, 0, 0));
  if (n !== dayNumber(at(d, 12)) || n !== dayNumber(at(d, 23, 59)) || n + 1 !== dayNumber(at(d + 1, 0, 0))) wrongDays++;
}
check('the day changes at local midnight on each of 800 days', wrongDays === 0, `wrong: ${wrongDays}`);

const newYear = new Date(2027, 0, 1, 9);
const gapOf = (savedDayOfYear: number) => dayNumber(newYear) - fromUtcDayOfYear(savedDayOfYear, newYear);
check('an old day from December belongs to last year', gapOf(365) === 1);
check('an old day from today or, in UTC, tomorrow counts as today', gapOf(1) === 0 && gapOf(2) === 0);
check('an old day that UTC put one day earlier counts as yesterday', gapOf(364) === 1);
check('an older day stays a break', gapOf(363) === 3 && gapOf(300) === 66);

const store = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
const streaks = [29, 30, 31, 32, 33].map(day => recordResult(dayNumber(new Date(2026, 11, day, 8))).streak);
check('the quiz streak goes on over New Year', streaks.join() === '1,2,3,4,5', streaks.join());

let calls = 0;
const puzzle = { id: 'p', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', solution: ['Rd8#'], theme: 'mate', rating: 800, mateIn: 1, description: '' };
globalThis.fetch = async () => { calls++; if (calls === 1) throw new Error('offline'); return new Response(JSON.stringify([puzzle])); };
const first = await loadPuzzles().then(() => 'loaded', () => 'failed');
const [a, b] = await Promise.all([loadPuzzles(), loadPuzzles()]);
await loadPuzzles();
check('puzzles load after a failed first try, with one fetch for all callers', first === 'failed' && a === b && a[0].color === 'white' && calls === 2, `fetches: ${calls}`);
check('there is a daily puzzle, and none for an empty pool', dailyPuzzle(a)?.id === 'p' && dailyPuzzle([]) === null);

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
