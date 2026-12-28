import React, { useEffect, useMemo, useState } from 'react';
import { ACHIEVEMENTS } from '../achievements/achievementsData';
import { loadAchievementState } from '../achievements/achievementStore';
import { loadPuzzles } from '../puzzles/puzzlePool';
import type { Puzzle } from '../puzzles/types';

export const AnalyticsView: React.FC = () => {
  const state = useMemo(() => loadAchievementState(), []);
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);

  useEffect(() => {
    let active = true;
    loadPuzzles()
      .then((pool) => { if (active) setPuzzles(pool); })
      .catch(() => { /* offline: the counters stay without a total */ });
    return () => {
      active = false;
    };
  }, []);

  const totalPuzzles = puzzles.length;
  // Solved puzzles that have since left the pool must not count against its size.
  const solvedInPool = useMemo(() => {
    const solved = new Set(state.solvedPuzzleIds);
    return puzzles.filter((p) => solved.has(p.id)).length;
  }, [puzzles, state]);
  const puzzlePct = totalPuzzles > 0 ? Math.round((solvedInPool / totalPuzzles) * 100) : null;
  const unlockedBadges = Object.keys(state.unlockedAt).length;
  const totalBadges = ACHIEVEMENTS.length;

  const themeBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of puzzles) {
      counts[p.theme] = (counts[p.theme] ?? 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [puzzles]);

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '24px 16px' }}>
      <h2 style={{ margin: '0 0 6px', fontSize: 26 }}>Analytics Dashboard</h2>
      <p style={{ margin: '0 0 24px', opacity: 0.75 }}>Your training progress across puzzles, themes, courses, and badges.</p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14, marginBottom: 24 }}>
        <div style={{ padding: 16, borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.03)' }}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>Puzzles Solved</div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 4 }}>{puzzlePct === null ? state.puzzlesSolved : `${solvedInPool} / ${totalPuzzles}`}</div>
          <div style={{ fontSize: 12, color: '#4caf50', marginTop: 4 }}>{puzzlePct === null ? '\u00A0' : `${puzzlePct}% complete`}</div>
        </div>
        <div style={{ padding: 16, borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.03)' }}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>Themes Mastered</div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 4 }}>{state.solvedThemes.length}</div>
          <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>Unique tactical motifs</div>
        </div>
        <div style={{ padding: 16, borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.03)' }}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>Courses Explored</div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 4 }}>{state.coursesViewed}</div>
          <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>Opening repertoire</div>
        </div>
        <div style={{ padding: 16, borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.03)' }}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>Badges Unlocked</div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 4 }}>{unlockedBadges} / {totalBadges}</div>
          <div style={{ fontSize: 12, color: '#64b5f6', marginTop: 4 }}>{Math.round((unlockedBadges / totalBadges) * 100)}% earned</div>
        </div>
      </div>

      <div style={{ padding: 18, borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.03)' }}>
        <h3 style={{ margin: '0 0 14px', fontSize: 17 }}>Puzzle Library by Theme</h3>
        {themeBreakdown.length === 0 ? (
          <p style={{ margin: 0, opacity: 0.7 }}>Loading puzzle library stats...</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {themeBreakdown.map(([theme, count]) => {
              const mastered = state.solvedThemes.includes(theme);
              const widthPct = Math.round((count / totalPuzzles) * 100);
              return (
                <div key={theme}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                    <span>
                      {theme} {mastered ? '✓' : ''}
                    </span>
                    <span style={{ opacity: 0.75 }}>{count} puzzles</span>
                  </div>
                  <div style={{ height: 8, borderRadius: 999, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.max(6, widthPct)}%`, height: '100%', background: mastered ? '#4caf50' : '#64b5f6' }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
