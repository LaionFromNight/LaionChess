// The names of about 3,800 opening positions (public/openings/names.json, built
// by scripts/build-opening-names.ts). Loaded only by the views that need them.

export interface OpeningName {
  /** ECO code, e.g. "B90". */
  eco: string;
  /** Full name: "Sicilian Defense: Najdorf Variation, English Attack". */
  name: string;
  family: string;
}

/** The part of a full name before the first colon or comma: "Sicilian Defense". */
export function familyOf(name: string): string {
  return name.split(/[:,]/)[0];
}

/** Position key → [ECO code, full name]. */
export type OpeningCatalog = Record<string, [eco: string, name: string]>;

let pending: Promise<OpeningCatalog> | null = null;

async function fetchCatalog(): Promise<OpeningCatalog> {
  const res = await fetch('openings/names.json');
  if (!res.ok) throw new Error(`names.json: HTTP ${res.status}`);
  return await res.json() as OpeningCatalog;
}

/** The catalog, fetched once. A failed fetch is not remembered, so the next call tries again. */
export function loadOpeningCatalog(): Promise<OpeningCatalog> {
  pending ??= fetchCatalog().catch((e: unknown) => { pending = null; throw e; });
  return pending;
}
