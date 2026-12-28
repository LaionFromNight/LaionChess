// Main-line openings for the game review's opening recognition (LC-79).
// Data only — names, ECO codes and the opening moves as SAN from the initial
// position. Matching lives in src/openings/detectOpening.ts.

export interface OpeningLine {
  /** Common opening name (English — content data, like the quiz questions). */
  name: string;
  /** ECO code family, e.g. "C50". */
  eco: string;
  /** Opening moves as SAN, from the initial position. */
  moves: string[];
}

export const OPENINGS: OpeningLine[] = [
  { name: "Italian Game", eco: "C50", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"] },
  { name: "Two Knights Defense", eco: "C55", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6"] },
  { name: "Ruy López", eco: "C60", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5"] },
  { name: "King's Gambit", eco: "C30", moves: ["e4", "e5", "f4"] },
  { name: "Sicilian Defense", eco: "B20", moves: ["e4", "c5"] },
  { name: "Najdorf Variation", eco: "B90", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6"] },
  { name: "French Defense", eco: "C00", moves: ["e4", "e6"] },
  { name: "Caro-Kann Defense", eco: "B10", moves: ["e4", "c6"] },
  { name: "Queen's Gambit", eco: "D06", moves: ["d4", "d5", "c4"] },
  { name: "Queen's Gambit Declined", eco: "D30", moves: ["d4", "d5", "c4", "e6"] },
  { name: "Slav Defense", eco: "D10", moves: ["d4", "d5", "c4", "c6"] },
  { name: "King's Indian Defense", eco: "E61", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7"] },
  { name: "Nimzo-Indian Defense", eco: "E20", moves: ["d4", "Nf6", "c4", "e6", "Nc3", "Bb4"] },
  { name: "English Opening", eco: "A10", moves: ["c4"] },
  { name: "Philidor Defense", eco: "C41", moves: ["e4", "e5", "Nf3", "d6"] },
  { name: "Dutch Defense", eco: "A80", moves: ["d4", "f5"] },
  { name: "Benoni Defense", eco: "A56", moves: ["d4", "Nf6", "c4", "c5"] },
  { name: "Trompowsky Attack", eco: "A45", moves: ["d4", "Nf6", "Bg5"] },
  { name: "Benko Gambit", eco: "A57", moves: ["d4", "Nf6", "c4", "c5", "d5", "b5"] },
  { name: "Scotch Game", eco: "C44", moves: ["e4", "e5", "Nf3", "Nc6", "d4"] },
  { name: "London System", eco: "A48", moves: ["d4", "Nf6", "Nf3", "g6", "Bf4"] },
  { name: "Vienna Game", eco: "C25", moves: ["e4", "e5", "Nc3"] },
  { name: "Catalan Opening", eco: "E00", moves: ["d4", "Nf6", "c4", "e6", "g3"] },
  { name: "Grünfeld Defense", eco: "D80", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "d5"] },
  { name: "Bird's Opening", eco: "A02", moves: ["f4"] },
];