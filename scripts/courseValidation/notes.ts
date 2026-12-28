// Coach notes against the move they belong to. A note may open with its move
// ("7...Bg4 — pin the knight"); the number and the move must then be the real
// ones. Engine values are written from White's side, so the sign has to agree
// with the words next to it ("White is better (+0.6)").

import type { NormalizedPly, Problem } from './types';

const OPENING_MOVE = /^(\d+)(\.{1,3})\s?((?:O-O(?:-O)?|[KQRBNa-h][a-h1-8xKQRBN=]*)[+#]?)(?=[!?]*(?:\s|:|$))/;
const VERDICT = /\b(White|Black) is (?:\w+ )?(better|worse|winning)\b[^.;—()]*\(\s*(?:about )?([+−-])\d/g;

function moveLabel(index: number, san: string): string {
  return `${Math.floor(index / 2) + 1}${index % 2 === 0 ? '.' : '...'}${san}`;
}

export function checkNotes(file: string, lineId: string, plies: NormalizedPly[]): Problem[] {
  return plies.flatMap(({ san, note }, index) => {
    if (!note) return [];
    const messages: string[] = [];

    const opening = OPENING_MOVE.exec(note);
    const label = moveLabel(index, san);
    if (opening && opening[1] + opening[2] + opening[3] !== label) {
      messages.push(`the note opens with "${opening[0]}", but the move is ${label}`);
    }
    for (const [text, side, verdict, sign] of note.matchAll(VERDICT)) {
      const whiteAhead = (side === 'White') === (verdict !== 'worse');
      if (whiteAhead !== (sign === '+')) messages.push(`the words and the sign disagree: "${text}…"`);
    }
    return messages.map((message) => ({ file, lineId, ply: index + 1, message }));
  });
}
