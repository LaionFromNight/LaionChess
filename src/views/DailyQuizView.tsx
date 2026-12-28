import { useMemo, useState } from 'react';
import { dayNumber } from '../calendar/dayNumber';
import { dailyQuestions, grade, loadStreak, recordResult, type QuizStreak } from '../quiz/quizEngine';
import msgs from '../locales/dailyQuiz/en.json';

export default function DailyQuizView() {
  const qs = useMemo(() => dailyQuestions(), []);
  const day = useMemo(() => dayNumber(), []);
  const [streak, setStreak] = useState<QuizStreak>(() => loadStreak());
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Array<number | null>>([]);
  const [done, setDone] = useState(false);
  const [lastCorrect, setLastCorrect] = useState<boolean | null>(null);

  const answer = (optionIdx: number) => {
    setLastCorrect(optionIdx === qs[idx].correct);
    const next = [...answers.slice(0, idx), optionIdx];
    setAnswers(next);
    if (idx + 1 >= qs.length) {
      setStreak(recordResult(day));
      setDone(true);
    } else {
      setIdx(idx + 1);
      setLastCorrect(null);
    }
  };

  const restart = () => { setIdx(0); setAnswers([]); setDone(false); setLastCorrect(null); };
  const result = done ? grade(answers, qs) : null;

  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
        <h1 style={{ margin: '4px 0' }}>{msgs.title}</h1>
        <span style={{ opacity: 0.8, fontSize: 13, whiteSpace: 'nowrap' }}>
          {msgs.streak.replace('{n}', String(streak.streak))} · {msgs.best.replace('{n}', String(streak.best))}
        </span>
      </div>
      <p style={{ marginTop: 0, opacity: 0.75 }}>{msgs.subtitle}</p>

      {!done ? (
        <>
          <p style={{ fontSize: 13, opacity: 0.7 }}>{msgs.question.replace('{i}', String(idx + 1)).replace('{n}', String(qs.length))}</p>
          <p style={{ fontSize: 18, fontWeight: 600 }}>{qs[idx].question}</p>
          <div style={{ display: 'grid', gap: 8 }}>
            {qs[idx].options.map((opt, i) => (
              <button key={i} type="button" className="btn" style={{ textAlign: 'left' }} onClick={() => answer(i)}>
                {opt}
              </button>
            ))}
          </div>
          {lastCorrect !== null && (
            <p style={{ color: lastCorrect ? '#5a5' : '#e05555', marginTop: 10 }}>
              {lastCorrect ? msgs.correctMark : msgs.wrongMark}
            </p>
          )}
        </>
      ) : (
        result && (
          <>
            <h2 style={{ margin: '8px 0' }}>{msgs.resultTitle}</h2>
            <p style={{ fontSize: 20, fontWeight: 700 }}>{msgs.score.replace('{c}', String(result.correct)).replace('{n}', String(result.total))}</p>
            {qs.map((q) => (
              <div key={q.id} style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.12)', marginBottom: 8 }}>
                <p style={{ margin: '0 0 4px', fontWeight: 600 }}>{q.question}</p>
                <p style={{ margin: 0, opacity: 0.85 }}>
                  {msgs.correctAnswer} <strong style={{ color: '#5a5' }}>{q.options[q.correct]}</strong>
                </p>
                <p style={{ margin: '4px 0 0', opacity: 0.7, fontSize: 13 }}>{q.explanation}</p>
              </div>
            ))}
            <button type="button" className="btn btn-primary" onClick={restart}>{msgs.again}</button>
          </>
        )
      )}
    </div>
  );
}