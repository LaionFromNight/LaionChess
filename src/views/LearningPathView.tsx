import { useMemo } from 'react';
import { useCourses } from '../courses/useCourses';
import { nextStage, stageResults } from '../learning/learningPath';
import { loadLearningStats } from '../learning/learningStats';
import msgs from '../locales/learningPath/en.json';

interface Props {
  onNavigate: (view: string) => void;
}

const STAGE_NAMES: Record<string, string> = {
  openings: msgs.stageOpenings,
  tactics: msgs.stageTactics,
  mate: msgs.stageMate,
  endgames: msgs.stageEndgames,
};

export default function LearningPathView({ onNavigate }: Props) {
  const { courses, loading } = useCourses();
  const stats = useMemo(() => loadLearningStats(courses), [courses]);
  const results = useMemo(() => stageResults(stats), [stats]);
  const next = nextStage(stats);

  return (
    <div style={{ maxWidth: 880, margin: '0 auto', padding: 24 }}>
      <h1 style={{ margin: '8px 0 4px' }}>{msgs.title}</h1>
      <p style={{ marginTop: 0, opacity: 0.75 }}>{msgs.subtitle}</p>

      <div style={{ margin: '16px 0', padding: '12px 16px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(80,160,255,0.10)' }}>
        {loading ? (
          <span style={{ opacity: 0.7 }}>{msgs.loading}</span>
        ) : next ? (
          <span>
            {msgs.next}{' '}
            <strong>{next.icon} {STAGE_NAMES[next.id]}</strong>{' '}
            <button type="button" className="btn btn-sm btn-primary" onClick={() => onNavigate(next.targetView)}>{msgs.go}</button>
          </span>
        ) : (
          <span>{msgs.allDone}</span>
        )}
      </div>

      <div style={{ display: 'grid', gap: 12 }}>
        {results.map((r) => (
          <div key={r.stage.id} style={{ padding: '14px 16px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.12)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <strong>{r.stage.icon} {STAGE_NAMES[r.stage.id]}</strong>
              <span style={{ opacity: 0.8, fontVariantNumeric: 'tabular-nums' }}>
                {r.total > 0 ? `${r.done}/${r.total} · ` : ''}{r.percent}%
              </span>
            </div>
            <div style={{ marginTop: 10, height: 8, borderRadius: 4, background: 'rgba(255,255,255,0.12)' }}>
              <div style={{ height: '100%', width: `${r.percent}%`, borderRadius: 4, background: '#6aa7ff' }} />
            </div>
            <div style={{ marginTop: 10 }}>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate(r.stage.targetView)}>{msgs.go}</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}