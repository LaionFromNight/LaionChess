# trainer/

Opening-trainer session logic (LC-122 refactor — split out of `views/TrainerView`).

## Layout

- `useTrainerSession.ts` — the trainer **session state machine**: history, modes
  (learn / practice / drill / play), SRS / progress / stats, the opponent and
  demo reply loops, undo, hints, the keyboard-driven line flow, and the derived
  session data (counts, move pairs, seed text, can-interact). One job: the flow.

`views/TrainerView.tsx` consumes the hook and owns the **rendering and the board
aids** (eval bar via `useEngine`, best-move / book arrows, spotting overlay, book
panel, board sizing, flip). Adding a trainer feature: session logic → the hook;
display / rendering → the view. Keep the hook's return surface the contract —
the view destructures it and the JSX stays name-stable.