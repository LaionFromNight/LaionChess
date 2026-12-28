// Educational content for the tactical-motif library (LC-69). One entry per
// puzzle theme that exists in public/courses/puzzles.json. The view is driven by
// the data's own theme list (deriveThemes over puzzles.json); this file supplies
// the teaching text, exactly as src/data/endgames.ts carries the endgame
// lessons. Pure data — no UI, no logic. Player-facing content is English (like
// the rest of the app); the surrounding UI labels live in the locale, not here.
//
// Fields:
//   name      — display name for the theme
//   what      — "what it is": a plain-language definition
//   recognize — "how to recognize it": the signals to look for
//   example   — a short illustrative example (with piece notation)

export interface MotifInfo {
  name: string;
  what: string;
  recognize: string;
  example: string;
}

export const MOTIFS: Record<string, MotifInfo> = {
  fork: {
    name: 'Fork',
    what: 'One piece attacks two or more enemy pieces at the same time. The opponent can only save one, so you win the others.',
    recognize: 'Knights are the classic forkers, but pawns, queens and even a king move can fork. Look for one square that hits the king and a bigger piece, or two big pieces at once.',
    example: 'A knight lands on c7, forking the king on e8 and the rook on a8 — the king steps aside and Nxa8 wins the rook.',
  },
  pin: {
    name: 'Pin',
    what: 'A piece cannot move because doing so would expose a more valuable piece — or the king — behind it. A pinned piece is nearly frozen.',
    recognize: 'Line up your bishop, knight, queen or rook with an enemy piece and the king or queen behind it on the same rank, file or diagonal. Absolute pins (toward the king) never move; relative pins can be constrained.',
    example: 'A bishop on g5 pins the knight on f6 against the queen on d8 — the knight cannot move without losing the queen.',
  },
  'back-rank': {
    name: 'Back-rank mate',
    what: 'The king is caged on the last rank by its own pawns, and a rook or queen delivers mate along that rank.',
    recognize: 'A castled king behind a three-pawn shield with no escape square (no "luft"), plus an enemy rook or queen that can slide to the back rank.',
    example: 'Ra8# mates on the eighth rank while pawns on f7, g7 and h7 cage the king. Playing h3 to create luft prevents it.',
  },
  'attacking-f7': {
    name: 'Attacking f7 (and f2)',
    what: 'The f7 square in front of a castled king (f2 for White) is its weakest point — only the king defends it. Piling two pieces on it often breaks through.',
    recognize: 'A queen and bishop (or knight) both eyeing f7/f2, the king\'s defenders tied to other duties, and supporting pieces ready to join the attack.',
    example: 'Queen on h5 and bishop on c4 both hit f7; when Black cannot defend it well enough, the doubled pressure cracks open the castled king — the idea behind the Fried Liver and similar attacks.',
  },
  gambit: {
    name: 'Gambit',
    what: 'Material — usually a pawn — is offered early in exchange for faster development, open lines, or attacking chances.',
    recognize: 'An early pawn sacrifice (often the f-, e-, b- or d-pawn) aimed at development and initiative rather than at winning the pawn back.',
    example: 'In the King\'s Gambit, 1.e4 e5 2.f4 offers the f-pawn for rapid development and attack; 2...exf4 accepts the gambit.',
  },
  'opening-trap': {
    name: 'Opening trap',
    what: 'A prepared idea that baits the opponent into a move losing material or allowing mate — the bait looks like a free piece but is a trap.',
    recognize: 'Early queen and bishop sorties aimed at f7/f2, and "free" captures that actually walk into a quick mate or a loss.',
    example: 'The Scholar\'s-Mate trap: Bc4 and Qh5 both hit f7 — if Black overlooks it, for example with ...Nf6, Qxf7 is mate.',
  },
  mate: {
    name: 'Mating patterns',
    what: 'Finishing the king with a recurring pattern rather than a one-off calculation.',
    recognize: 'Learn the shapes: back-rank, ladder (two rooks), smothered (knight), Anastasia, two bishops, and the queen-and-king box.',
    example: 'Ladder mate: two rooks cut the king off one rank at a time and mate on the edge. Smothered mate: a knight mates while the king is caged by its own pieces.',
  },
  tactics: {
    name: 'Tactics',
    what: 'Forcing sequences — checks, captures and threats — that win material or mate. The umbrella over forks, pins, skewers, discovered attacks and sacrifices.',
    recognize: 'Scan for Checks, Captures and Threats; note overloaded, loose or undefended pieces and an exposed king.',
    example: 'A discovered attack: moving one piece opens a line so another strikes — the bishop leaves the e-file, and the rook behind it gives check or wins the queen.',
  },
  opening: {
    name: 'Opening principles',
    what: 'Sound early play: fight for the center, develop pieces quickly, and keep the king safe.',
    recognize: 'Center pawns, knights and bishops out toward the middle, early castling, and no repeated moves or premature queen runs.',
    example: '1.e4 or 1.d4 takes the center, Nf3/Nc6 and Bc4/Bd3 develop actively, then 0-0 — principles over a memorised move order.',
  },
  development: {
    name: 'Development',
    what: 'Bringing every piece to an active square efficiently and coordinating them before committing the whole army.',
    recognize: 'Each piece moves toward the action once; knights and bishops out, rooks connected, king castled — nothing left idle at home.',
    example: 'In the Giuoco Piano, Bc5 and Nf6 develop with pressure on the center and castling secures the king — development that also fights for the middle.',
  },
  endgame: {
    name: 'Endgame technique',
    what: 'After the trades, technique decides it: an active king, passed pawns, and correct piece placement.',
    recognize: 'King centralized, passed pawns pushed or blockaded, rooks placed behind passed pawns, and key squares or the opposition mattering.',
    example: 'King-and-pawn: seize the opposition and the key squares — the king on the sixth in front of the pawn wins, while the defender holds by taking the opposition.',
  },
  exchange: {
    name: 'The exchange',
    what: 'Deliberate trades — capturing or forcing the exchange of pieces, to win material or to defuse the opponent\'s activity.',
    recognize: 'Winning "the exchange" (a minor piece for a rook), or trading off a key attacker or defender to blunt an attack.',
    example: 'Eliminating Black\'s active dark-squared bishop removes a key attacker; separately, a bishop or knight capturing a rook wins the exchange.',
  },
  defensive: {
    name: 'Defensive resources',
    what: 'Saving a position that looks lost — a counter-sacrifice, interference, desperado, stalemate trick or precise defence that holds material or draws.',
    recognize: 'When under attack or a piece down, look for the move that changes the story: a zwischenzug, a deflection sacrifice, a blockade, or a forcing repetition.',
    example: 'Meeting Scholar\'s Mate with ...g6 (or ...Qe7) stops the queen or defends f7 and defuses the trap — an active resource instead of a passive pass.',
  },
  'smothered-mate': {
    name: 'Smothered mate',
    what: 'A knight mates a king boxed in by its own pieces — usually after a sacrifice drags the king to the corner.',
    recognize: 'The enemy king sits on h8 or a8 with its own pieces covering every escape square, and an enemy knight sits one hop from the mating square.',
    example: '…Qg1+! Rxg1 Nf2# — the classic smothered mate: the rook has to take the queen, which shuts in its own king, and the knight delivers mate.',
  },
  'discovered-attack': {
    name: 'Discovered attack',
    what: 'A piece moves aside and unleashes the attack of the piece behind it — often with check, so the opponent cannot answer both.',
    recognize: 'Two pieces lined up on one line, the front one free to move with tempo; the piece behind suddenly strikes a target that was masked.',
    example: 'A knight steps aside with check and the rook behind it captures the queen — the opponent must answer the check, not the new threat.',
  },
  skewer: {
    name: 'Skewer',
    what: 'The attack runs through a valuable piece to win another behind it — the reverse pin: the front piece must move, exposing the bigger prize.',
    recognize: 'Two valuable pieces on the same line with the front one king or equal in value; when it steps aside, the piece behind falls.',
    example: 'A rook checks the king on an open file; the king has to step aside, and the rook captures the queen that stood behind it.',
  },
  deflection: {
    name: 'Deflection',
    what: 'Forcing an enemy piece — or the king — away from a duty, onto a bad square, so that another target falls.',
    recognize: 'A piece guarding something important; a check, capture or threat drags it off that guard, and the defended target is taken right after.',
    example: 'A forcing check pulls the defending piece off its post — the pawn or square it guarded promotes or mates unmolested.',
  },
  promotion: {
    name: 'Promotion',
    what: 'A pawn reaches the last rank and is crowned — usually a queen, sometimes a rook or knight when that is stronger.',
    recognize: 'A passed pawn a few steps from the last rank, enemy pieces tied to stopping it, and the promotion square covered or forced.',
    example: 'b7-b8=Q+ crowns the pawn with check; an underpromotion to a rook or knight can dodge stalemate or fork — always calculate the piece you crown.',
  },
  'double-check': {
    name: 'Double check',
    what: 'Two pieces give check at the same time — the king cannot capture either of them, so only a king move answers.',
    recognize: 'A discovered check combined with a direct check: the piece that moves checks, and the piece behind it checks too.',
    example: 'A bishop moves aside with check while the queen behind also checks — the king must step aside and the moving piece stays free to capture.',
  },
};