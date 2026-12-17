/**
 * Demo-mode intro cards (Play mode): every line opens with a short title
 * sequence — course + side → line → variant — before the pieces start
 * moving. Presentational only: TrainerView owns the step timing and the
 * skip (click / Space). All strings arrive as props from the locales.
 */
interface LineIntroProps {
  step: 1 | 2 | 3;
  courseName: string;
  sideLabel: string;
  lineName: string;
  variant: string;
  seedText: string;
  nowPlaying: string;
  lineLabel: string;
  variantLabel: string;
  skipHint: string;
}

export default function LineIntro({
  step, courseName, sideLabel, lineName, variant, seedText,
  nowPlaying, lineLabel, variantLabel, skipHint,
}: LineIntroProps) {
  return (
    <div className="line-intro">
      {/* key={step} remounts the card so the fade-in animation replays per step. */}
      <div className="li-card fade-in-up" key={step}>
        {step === 1 && (
          <>
            <div className="li-eyebrow">{nowPlaying}</div>
            <div className="li-title">{courseName}</div>
            <div className="li-sub">{sideLabel}</div>
          </>
        )}
        {step === 2 && (
          <>
            <div className="li-eyebrow">{lineLabel}</div>
            <div className="li-title">{lineName}</div>
          </>
        )}
        {step === 3 && (
          <>
            <div className="li-eyebrow">{variantLabel}</div>
            <div className="li-title">{variant}</div>
            {seedText ? <div className="li-seed">{seedText}</div> : null}
          </>
        )}
        <div className="li-hint">{skipHint}</div>
      </div>
    </div>
  );
}