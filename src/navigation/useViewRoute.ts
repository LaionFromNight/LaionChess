import { useCallback, useEffect, useState } from 'react';
import { hashForView, viewFromHash } from './viewHash';
import type { ActiveView } from './views';

type Navigate = (view: ActiveView, options?: { replace?: boolean }) => void;

/**
 * The current view, kept in step with the address bar: a refresh stays on the
 * view and the browser's back / forward buttons walk through the views.
 *
 * Only the hash changes. The path must stay as it is, because the app is served
 * from a sub-path (/LaionChess/) and `/` is somebody else's page there.
 */
export function useViewRoute(): [ActiveView, Navigate] {
  const [view, setView] = useState<ActiveView>(() => viewFromHash(window.location.hash));

  useEffect(() => {
    const onPopState = () => setView(viewFromHash(window.location.hash));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback<Navigate>((next, { replace = false } = {}) => {
    const { pathname, search, hash } = window.location;
    if (hash !== hashForView(next)) {
      const url = pathname + search + hashForView(next);
      if (replace) window.history.replaceState(null, '', url);
      else window.history.pushState(null, '', url);
    }
    setView(next);
  }, []);

  return [view, navigate];
}
