import { useEffect, useState } from 'react';
import { loadOpeningCatalog, type OpeningCatalog } from './openingCatalog';

/** The opening names: null while they load, empty when they cannot be loaded. */
export function useOpeningCatalog(): OpeningCatalog | null {
  const [catalog, setCatalog] = useState<OpeningCatalog | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadOpeningCatalog().catch(() => ({})).then((names) => { if (!cancelled) setCatalog(names); });
    return () => { cancelled = true; };
  }, []);
  return catalog;
}
