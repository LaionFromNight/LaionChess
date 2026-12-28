// Opening recognition: play the game backwards until a named position is found.
// Names belong to positions, so a transposition gets the right name too.

import type { GameState } from '../chess/types';
import { familyOf, type OpeningCatalog, type OpeningName } from './openingCatalog';
import { positionKey } from './positionKey';

/** Named positions are all within the opening; later ones need no look-up. */
export const LAST_NAMED_PLY = 36;

/** `states` starts with the initial position. Null when no position has a name. */
export function detectOpening(catalog: OpeningCatalog, states: GameState[]): OpeningName | null {
  for (let i = Math.min(states.length - 1, LAST_NAMED_PLY); i > 0; i--) {
    const entry = catalog[positionKey(states[i])];
    if (entry) return { eco: entry[0], name: entry[1], family: familyOf(entry[1]) };
  }
  return null;
}
