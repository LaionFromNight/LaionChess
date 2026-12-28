import { isView, type ActiveView } from './views';

/** `#/openings` → `openings`. An empty or unknown hash is Home. */
export function viewFromHash(hash: string): ActiveView {
  const name = hash.replace(/^#?\/?/, '');
  return isView(name) ? name : 'home';
}

/** `openings` → `#/openings`. Home has no hash, so its address stays clean. */
export function hashForView(view: ActiveView): string {
  return view === 'home' ? '' : `#/${view}`;
}
