// Daily-quiz question pool (LC-76). Pure data — the engine (src/quiz/quizEngine.ts)
// picks the daily set and grades answers; the view renders. Categories: rules,
// history, etiquette, famous (games and mates). `correct` is the option index.

export type QuizCategory = 'rules' | 'history' | 'etiquette' | 'famous';

export interface QuizQuestion {
  id: string;
  category: QuizCategory;
  question: string;
  options: string[];
  correct: number;
  explanation: string;
}

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  { id: 'q01', category: 'rules', question: 'Which piece moves only diagonally?', options: ['Knight', 'Bishop', 'Rook', 'Queen'], correct: 1, explanation: 'Bishops slide diagonally and stay on their starting colour forever.' },
  { id: 'q02', category: 'rules', question: 'How many squares can a queen reach from an empty central square?', options: ['21', '27', '14', '8'], correct: 1, explanation: 'From d4/d5-type centres the queen covers 27 squares — the maximum on an 8×8 board.' },
  { id: 'q03', category: 'rules', question: 'Moving the king two squares toward a rook is called…', options: ['En passant', 'Castling', 'Forking', 'Promoting'], correct: 1, explanation: 'Castling is the one move that shifts two pieces at once: king two squares, rook to the other side.' },
  { id: 'q04', category: 'rules', question: 'Which piece is worth about three points?', options: ['Pawn', 'Queen', 'Knight', 'Rook'], correct: 2, explanation: 'Knight ≈ bishop ≈ 3 points; rook ≈ 5; queen ≈ 9.' },
  { id: 'q05', category: 'rules', question: 'Can a pawn ever move backwards?', options: ['Yes, on its first move', 'Yes, if it captures', 'Never', 'Only after promotion'], correct: 2, explanation: 'Pawns only advance. Promotion changes the piece, not the pawn’s movement.' },
  { id: 'q06', category: 'rules', question: 'A pawn promotes when it reaches…', options: ['The 4th rank', 'Any empty rank', 'The farthest rank from its start', 'The king’s square'], correct: 2, explanation: 'Reaching rank 8 (for White) or rank 1 (for Black) forces a promotion — usually to a queen.' },
  { id: 'q07', category: 'rules', question: 'How many squares does a king control on an open board?', options: ['8', '12', '6', 'It depends on position'], correct: 0, explanation: 'A safe, centralised king always controls exactly 8 adjacent squares.' },
  { id: 'q08', category: 'rules', question: 'En passant captures a pawn that…', options: ['Moved two squares from its start', 'Captured diagonally', 'Skipped a rank', 'Is pinned'], correct: 0, explanation: 'If a pawn advances two squares and lands beside an enemy pawn, that pawn may capture it “in passing” — only immediately.' },
  { id: 'q09', category: 'rules', question: 'The most common promotion piece is…', options: ['Rook', 'Queen', 'Knight', 'Bishop'], correct: 1, explanation: 'The queen is the default; underpromotion (rook/knight/bishop) happens in rare tactical spots.' },
  { id: 'q10', category: 'rules', question: 'Stalemate is…', options: ['A win for the attacker', 'A draw: no legal moves, but not in check', 'A draw agreed by players', 'Checkmate without a queen'], correct: 1, explanation: 'Side to move has no legal move and is not in check — the game is a draw immediately.' },
  { id: 'q11', category: 'rules', question: 'How many pawns does each side start with?', options: ['6', '7', '8', '10'], correct: 2, explanation: 'Eight pawns on rank 2 (White) / rank 7 (Black).' },
  { id: 'q12', category: 'rules', question: 'A knight fork attacks…', options: ['Two pieces at once', 'The king only', 'A pinned piece', 'Two squares'], correct: 0, explanation: 'One knight move hits two (or more) targets at the same time, and the opponent can save only one.' },
  { id: 'q13', category: 'history', question: 'Chess originated in…', options: ['Persia', 'India', 'China', 'Arabia'], correct: 1, explanation: 'From Indian chaturanga (~6th century), via Persian shatranj to the modern game.' },
  { id: 'q14', category: 'history', question: '“Checkmate” comes from the Persian…', options: ['“Shah mat” — the king is helpless', '“Pyan” — pawn', '“Rukh” — chariot', '“Faras” — horse'], correct: 0, explanation: 'Shah mat = “the king is dead/helpless”; the phrase survived into English via French.' },
  { id: 'q15', category: 'history', question: 'The first official World Chess Champion (1886) was…', options: ['Emanuel Lasker', 'Wilhelm Steinitz', 'José Raúl Capablanca', 'Mikhail Botvinnik'], correct: 1, explanation: 'Steinitz beat Zukertort in 1886 in the first officially recognised world championship.' },
  { id: 'q16', category: 'history', question: 'The first official Women’s World Champion (1927) was…', options: ['Judit Polgar', 'Vera Menchik', 'Hou Yifan', 'Anna Rudolf'], correct: 1, explanation: 'Menchik held the title from 1927 until her death in 1944.' },
  { id: 'q17', category: 'history', question: 'Fischer’s randomised chess variant is called…', options: ['Chess960', 'Fischer Random', 'Both A and B', 'Suicide chess'], correct: 2, explanation: 'The variant is known by both names — Chess960 and Fischer Random Chess.' },
  { id: 'q18', category: 'history', question: 'The 1972 “Match of the Century” was…', options: ['Karpov vs Korchnoi', 'Fischer vs Spassky', 'Carlsen vs Anand', 'Kasparov vs Deep Blue'], correct: 1, explanation: 'Fischer beat Spassky in Reykjavik 1972 to claim the world title.' },
  { id: 'q19', category: 'history', question: 'Deep Blue defeated which world champion in 1997?', options: ['Kasparov', 'Kramnik', 'Anand', 'Topalov'], correct: 0, explanation: 'Kasparov lost the rematch in New York — the first computer win over a reigning champion in a match.' },
  { id: 'q20', category: 'etiquette', question: 'Before adjusting a misplaced piece you should say…', options: ['“Check”', '“J’adoube” (I adjust)', 'Nothing — just fix it', '“Pause”'], correct: 1, explanation: 'J’adoube (or “I adjust”) protects you from the touch-move rule.' },
  { id: 'q21', category: 'etiquette', question: 'Under touch-move rules, touching a piece means…', options: ['You may move it anywhere', 'You must move it if legal', 'The opponent may move it', 'Nothing if you say “sorry”'], correct: 1, explanation: 'Intentionally touching a piece obliges you to move (or capture) it if a legal move exists.' },
  { id: 'q22', category: 'etiquette', question: 'After the game, players should…', options: ['Leave immediately', 'Shake hands', 'Argue the result', 'Start a new game'], correct: 1, explanation: 'A handshake (or nod) after the game is universal chess etiquette.' },
  { id: 'q23', category: 'etiquette', question: 'Which is considered rude at the board?', options: ['Offering a draw', 'Using your phone / distracting the opponent', 'Writing notes', 'Taking a bathroom break'], correct: 1, explanation: 'Phones, noise and distracting behaviour disrupt the opponent — it’s a rules/etiquette violation.' },
  { id: 'q24', category: 'famous', question: 'Scholar’s Mate finishes in how many moves?', options: ['2', '3', '4', '5'], correct: 2, explanation: '1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6 4.Qxf7# — the queen, protected by the bishop, mates on f7.' },
  { id: 'q25', category: 'famous', question: 'The shortest possible mate (Fool’s Mate) takes…', options: ['1 move', '2 moves', '3 moves', '4 moves'], correct: 1, explanation: '1.f3 e5 2.g4 Qh4# — two moves, and it’s White’s own fault.' },
  { id: 'q26', category: 'famous', question: 'The “Opera Game” (1858) was played by…', options: ['Morphy vs Duke Karl / Count Isouard', 'Anderssen vs Kieseritzky', 'Capablanca vs Marshall', 'Peterson vs Nimzowitsch'], correct: 0, explanation: 'Morphy won brilliantly in a box at the Paris Opera — a model of development and attack.' },
  { id: 'q27', category: 'famous', question: 'The “Immortal Game” (1851) featured Anderssen sacrificing…', options: ['Both rooks', 'Both rooks, a bishop and the queen', 'The queen only', 'A knight and pawn'], correct: 1, explanation: 'Anderssen gave up a bishop, both rooks and finally the queen, then mated Kieseritzky with his three minor pieces.' },
  { id: 'q28', category: 'famous', question: 'A smothered mate is delivered by…', options: ['The queen', 'A knight', 'A bishop', 'A rook'], correct: 1, explanation: 'The knight jumps over the king’s own pieces, which leave the king no square to escape to.' },
  { id: 'q29', category: 'famous', question: 'The “Greek Gift” sacrifice is…', options: ['Bxh7+ (or Bxh2+) against a castled king', 'A pawn push to h5', 'A queen sac on h7', 'A knight sac on f7'], correct: 0, explanation: 'Bxh7+ lures the king out — typically followed by Ng5+, Qh5 and a mating attack.' },
  { id: 'q30', category: 'famous', question: 'The Lucena and Philidor positions belong to…', options: ['Rook endgames', 'Knight endgames', 'Opposite-colour bishops', 'King and pawn vs king'], correct: 0, explanation: 'Lucena = building a bridge to win; Philidor = the key drawing technique in rook endgames.' },
];