// Opening recognition for the game review (LC-79): pure SAN-prefix matching
// over the opening data. The longest matching line wins, so a game starting
// 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 reports the Najdorf, not the
// generic Sicilian.

import { OPENINGS, type OpeningLine } from '../data/openings';

/**
 * The longest opening whose SAN sequence is a prefix of the played moves.
 * Null when nothing matches (a quiet first move, or unusual play).
 */
export function detectOpening(sanMoves: string[]): OpeningLine | null {
  let best: OpeningLine | null = null;
  for (const o of OPENINGS) {
    if (o.moves.length > sanMoves.length) continue;
    const matches = o.moves.every((m, i) => sanMoves[i] === m);
    if (matches && (best === null || o.moves.length > best.moves.length)) best = o;
  }
  return best;
}