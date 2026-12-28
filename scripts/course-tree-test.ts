// M1.1 course-tree logic test (node, tsx). Run: npx tsx scripts/course-tree-test.ts
import { buildChapters, flattenChapters, unlockedStudyIds, chapterLearned, shuffleLineIds } from '../src/course-tree/courseTree';
import type { Course } from '../src/courses/useCourses';
import type { Progress } from '../src/courses/progress';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const course: Course = {
  id: 't',
  name: 'Test',
  playAs: 'w',
  lines: [
    { id: 'm1', name: 'Main 1', tag: 'Main', plies: [{ san: 'e4' }] },
    { id: 'm2', name: 'Main 2', tag: 'Main', plies: [{ san: 'e4' }] },
    { id: 's1', name: 'Side 1', tag: 'Sideline', plies: [{ san: 'e4' }] },
    { id: 't1', name: 'Trap 1', tag: 'Trap', plies: [{ san: 'e4' }] },
    { id: 'x9', name: 'Weird', tag: 'Zeta', plies: [{ san: 'e4' }] },
    { id: 'x1', name: 'Weird2', tag: 'Alpha', plies: [{ san: 'e4' }] },
  ],
};

const chapters = buildChapters(course);
check('chapters grouped by tag', chapters.length === 5, chapters.map(c => c.tag).join(','));
check('chapter order Main→Sideline→Trap then alpha', chapters.map(c => c.tag).join(',') === 'Main,Sideline,Trap,Alpha,Zeta');
check('flatten keeps study order', flattenChapters(chapters).map(l => l.id).join(',') === 'm1,m2,s1,t1,x1,x9');

const empty: Progress = { learn: {}, practice: {}, drill: {}, play: {} };
const open0 = unlockedStudyIds(course, empty);
check('only first study unlocked at start', open0.size === 1 && open0.has('m1'));

const afterM1: Progress = { ...empty, learn: { m1: true } };
const open1 = unlockedStudyIds(course, afterM1);
check('second study unlocks after first learned', open1.has('m1') && open1.has('m2') && !open1.has('s1'));

const afterM2: Progress = { ...empty, learn: { m1: true, m2: true } };
const open2 = unlockedStudyIds(course, afterM2);
check('cross-chapter unlock follows flatten order', open2.has('s1') && !open2.has('t1'));

const stats = chapterLearned(chapters[0], afterM1);
check('chapter stats count learned', stats.learned === 1 && stats.total === 2);

const ids = course.lines.map(l => l.id);
const shuffled = shuffleLineIds(ids);
check('shuffle is a permutation', shuffled.length === ids.length && [...shuffled].sort().join(',') === ids.slice().sort().join(','));
// One shuffle may land on the input order by chance (1 in 720), twenty in a row may not.
check('shuffle changes the order', Array.from({ length: 20 }, () => shuffleLineIds(ids)).some(s => s.join(',') !== ids.join(',')));

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);