import React, { useMemo, useState } from 'react';
import { ACHIEVEMENTS } from '../achievements/achievementsData';
import { getAchievementProgress, loadAchievementState } from '../achievements/achievementStore';
import type { AchievementCategory } from '../achievements/types';

type FilterTab = 'all' | AchievementCategory;

const CATEGORY_LABELS: Record<FilterTab, string> = {
  all: 'All',
  puzzles: 'Puzzles',
  openings: 'Openings',
  mastery: 'Mastery',
  streak: 'Milestones',
};

export const AchievementsView: React.FC = () => {
  const [filter, setFilter] = useState<FilterTab>('all');
  const state = useMemo(() => loadAchievementState(), []);

  const unlockedCount = Object.keys(state.unlockedAt).length;
  const totalCount = ACHIEVEMENTS.length;
  const completionPct = Math.round((unlockedCount / totalCount) * 100);

  const visibleAchievements = useMemo(() => {
    if (filter === 'all') return ACHIEVEMENTS;
    return ACHIEVEMENTS.filter((a) => a.category === filter);
  }, [filter]);

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '24px 16px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 26 }}>Achievements</h2>
          <p style={{ margin: '4px 0 0', opacity: 0.75 }}>
            {unlockedCount} of {totalCount} unlocked ({completionPct}%)
          </p>
        </div>
        <div style={{ minWidth: 220, flex: '0 1 280px' }}>
          <div style={{ height: 10, borderRadius: 999, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
            <div style={{ width: `${completionPct}%`, height: '100%', background: '#4caf50', transition: 'width 0.3s ease' }} />
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        {(Object.keys(CATEGORY_LABELS) as FilterTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            className={`btn ${filter === tab ? 'btn-primary' : ''}`}
            onClick={() => setFilter(tab)}
          >
            {CATEGORY_LABELS[tab]}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 14 }}>
        {visibleAchievements.map((def) => {
          const unlocked = Boolean(state.unlockedAt[def.id]);
          const progress = Math.min(def.target, getAchievementProgress(def, state));
          const pct = Math.round((progress / def.target) * 100);

          return (
            <div
              key={def.id}
              style={{
                padding: 16,
                borderRadius: 12,
                border: unlocked ? '1px solid rgba(76, 175, 80, 0.6)' : '1px solid rgba(255,255,255,0.12)',
                background: unlocked ? 'rgba(76, 175, 80, 0.1)' : 'rgba(255,255,255,0.03)',
                opacity: unlocked ? 1 : 0.78,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 28, filter: unlocked ? 'none' : 'grayscale(100%)' }}>{def.icon}</span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{def.title}</div>
                  <div style={{ fontSize: 12, opacity: 0.75 }}>{def.description}</div>
                </div>
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, opacity: 0.75, marginBottom: 4 }}>
                  <span>{unlocked ? 'Unlocked' : 'Progress'}</span>
                  <span>{progress} / {def.target}</span>
                </div>
                <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: unlocked ? '#4caf50' : '#64b5f6' }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
