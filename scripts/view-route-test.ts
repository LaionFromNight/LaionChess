// View ↔ address bar mapping (node, tsx). Run: npx tsx scripts/view-route-test.ts
import { hashForView, viewFromHash } from '../src/navigation/viewHash';
import { VIEWS } from '../src/navigation/views';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const broken = VIEWS.filter(v => viewFromHash(hashForView(v)) !== v);
check('every view survives a round trip through the address', broken.length === 0, broken.join(','));
check('home has no hash', hashForView('home') === '');
check('empty hash is home', viewFromHash('') === 'home' && viewFromHash('#') === 'home' && viewFromHash('#/') === 'home');
check('unknown hash is home', viewFromHash('#/no-such-view') === 'home');
check('hash without a slash still works', viewFromHash('#openings') === 'openings');

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
