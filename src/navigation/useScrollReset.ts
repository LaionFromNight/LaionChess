import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { ActiveView } from './views';

/**
 * Start every view at the top. All views share one scroll container, so without
 * this a new view opens wherever the previous one was scrolled to. On phones the
 * page itself scrolls instead of the container, hence both resets.
 */
export function useScrollReset<T extends HTMLElement>(view: ActiveView): RefObject<T | null> {
  const container = useRef<T>(null);
  useLayoutEffect(() => {
    container.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [view]);
  return container;
}
