import React, { useMemo, useState } from 'react';
import MiniBoard from '../components/MiniBoard';
import msgs from '../locales/blunders/en.json';
import {
  clearBlunderEvents,
  getBlunderStats,
  loadBlunderEvents,
  type BlunderSeverity,
} from '../blunder';

const SEVERITY_COLORS: Record<BlunderSeverity, string> = {
  blunder: '#ef5350',
  mistake: '#ffa726',
  inaccuracy: '#ffee58',
};

export const BlunderTrackerView: React.FC<{ onReview: () => void }> = ({ onReview }) => {
  const [events, setEvents] = useState(() => loadBlunderEvents());
  const [filter, setFilter] = useState<'all' | BlunderSeverity>('all');

  const stats = useMemo(() => getBlunderStats(events), [events]);
  const visible = useMemo(() => {
    if (filter === 'all') return events;
    return events.filter((e) => e.severity === filter);
  }, [events, filter]);

  const handleClear = () => {
    clearBlunderEvents();
    setEvents([]);
  };

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '24px 16px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 26 }}>{msgs.title}</h2>
          <p style={{ margin: '4px 0 0', opacity: 0.75 }}>
            {msgs.subtitle}
          </p>
        </div>
        {events.length > 0 && (
          <button type="button" className="btn" onClick={handleClear}>
            {msgs.clear}
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 20 }}>
        <div style={{ padding: 14, borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.03)' }}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>{msgs.total}</div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{stats.total}</div>
        </div>
        <div style={{ padding: 14, borderRadius: 12, border: '1px solid rgba(239,83,80,0.35)', background: 'rgba(239,83,80,0.08)' }}>
          <div style={{ fontSize: 12, opacity: 0.8 }}>{msgs.blunders}</div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4, color: '#ef5350' }}>{stats.blunders}</div>
        </div>
        <div style={{ padding: 14, borderRadius: 12, border: '1px solid rgba(255,167,38,0.35)', background: 'rgba(255,167,38,0.08)' }}>
          <div style={{ fontSize: 12, opacity: 0.8 }}>{msgs.mistakes}</div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4, color: '#ffa726' }}>{stats.mistakes}</div>
        </div>
        <div style={{ padding: 14, borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.03)' }}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>{msgs.avgDrop}</div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{msgs.cp.replace('{n}', String(stats.avgDropCp))}</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        {(['all', 'blunder', 'mistake', 'inaccuracy'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            className={`btn ${filter === tab ? 'btn-primary' : ''}`}
            onClick={() => setFilter(tab)}
          >
            {msgs[tab]}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div style={{ padding: 24, borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', textAlign: 'center', opacity: 0.75 }}>
          <p style={{ margin: events.length === 0 ? '0 0 14px' : 0 }}>{events.length === 0 ? msgs.empty : msgs.emptyFilter}</p>
          {events.length === 0 && <button type="button" className="btn btn-primary btn-sm" onClick={onReview}>{msgs.toReview}</button>}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {visible.map((ev) => (
            <div
              key={ev.id}
              style={{
                padding: 14,
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.12)',
                background: 'rgba(255,255,255,0.03)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ width: 96, flex: '0 0 96px' }}><MiniBoard fen={ev.fen} flipped={ev.player === 'black'} /></div>
              <div style={{ flex: 1, minWidth: 140 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ color: SEVERITY_COLORS[ev.severity], fontWeight: 700, textTransform: 'uppercase', fontSize: 12 }}>
                    {msgs[ev.severity]}
                  </span>
                  <strong>{ev.moveNumber} {ev.moveSan}</strong>
                  {ev.bestMoveSan && <span style={{ opacity: 0.75, fontSize: 13 }}>{msgs.best.replace('{san}', ev.bestMoveSan)}</span>}
                </div>
                <div style={{ fontSize: 12, opacity: 0.65, marginTop: 4 }}>
                  {new Date(ev.createdAt).toLocaleString()}
                </div>
              </div>
              <div style={{ fontWeight: 700, color: SEVERITY_COLORS[ev.severity] }}>{msgs.cp.replace('{n}', `−${ev.evalDropCp}`)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
