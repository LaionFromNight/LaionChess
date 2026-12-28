// Guided interactive lessons for beginners (LC-80). Content data — lesson
// titles, prompts and explanations live here (like the quiz questions and the
// tactical motifs); progression logic lives in src/lessons/lessonEngine.ts.

export interface LessonStep {
  /** The move for this step as SAN, played from the position before it. */
  san: string;
  /** True = the learner plays this move; false = it is played automatically. */
  player: boolean;
  /** Short prompt shown while the learner is to play. */
  hint?: string;
  /** Explanation revealed once the move is (correctly) played. */
  explain?: string;
}

export interface Lesson {
  id: string;
  title: string;
  /** Optional custom start position (FEN); default = the standard initial position. */
  startFen?: string;
  steps: LessonStep[];
}

export const LESSONS: Lesson[] = [
  {
    id: 'italian-basics',
    title: 'Italian Game basics',
    steps: [
      { san: 'e4', player: true, hint: 'Claim the center — the most common first move.', explain: '1.e4 grabs central space and opens lines for the bishop and the queen.' },
      { san: 'e5', player: false, explain: 'Black mirrors you in the center.' },
      { san: 'Nf3', player: true, hint: 'Develop the knight with a threat — it attacks e5.', explain: '2.Nf3 develops with purpose and prepares castling.' },
      { san: 'Nc6', player: false, explain: 'Black develops and defends e5.' },
      { san: 'Bc4', player: true, hint: 'Place the bishop on its most active diagonal.', explain: '3.Bc4 — the Italian Game: the bishop targets f7, the weakest point in Black\'s camp, and White is ready to castle.' },
    ],
  },
  {
    id: 'scholars-mate',
    title: "Scholar's mate",
    steps: [
      { san: 'e4', player: true, hint: 'Begin as you mean to continue.', explain: '1.e4 — the classic start.' },
      { san: 'e5', player: false },
      { san: 'Qh5', player: true, hint: "Bring the queen out early — she eyes f7, Black's weakest point.", explain: '2.Qh5 attacks the e5 pawn and eyes f7.' },
      { san: 'Nc6', player: false, explain: 'Black develops and defends e5.' },
      { san: 'Bc4', player: true, hint: 'One more piece joins the attack on f7.', explain: '3.Bc4 piles onto f7: the pawn is attacked twice and defended only by the king.' },
      { san: 'Nf6', player: false, explain: '3...Nf6 attacks the queen but overlooks mate on f7. 3...g6 or 3...Qe7 was needed.' },
      { san: 'Qxf7#', player: true, hint: 'Finish it — the queen captures on f7 with mate.', explain: '4.Qxf7# — Scholar\'s mate! The queen is protected by the bishop, and the king\'s own pieces block every escape.' },
    ],
  },
  {
    id: 'back-rank-mate',
    title: 'Back-rank mate',
    startFen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
    steps: [
      { san: 'Ra8#', player: true, hint: 'The black king is shut in by his own pawns. Find the back-rank mate.', explain: 'Ra8# — the rook slides to the eighth rank; the king\'s shelter pawns become its prison.' },
    ],
  },
];