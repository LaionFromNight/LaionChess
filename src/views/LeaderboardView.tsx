import React, { useMemo, useState } from 'react';
import {
  buildLeaderboard,
  loadPlayerName,
  savePlayerName,
  type LeaderboardSort,
} from '../leaderboard';

export const LeaderboardView: React.FC = () => {
  const [sortBy, setSortBy] = useState<LeaderboardSort>('rating');
  const [playerName, setPlayerName] = useState(() => loadPlayerName());

  const entries = useMemo(() => buildLeaderboard(playerName, sortBy), [playerName, sortBy]);

  const handleNameChange = (value: string) => {
    setPlayerName(value);
    savePlayerName(value);
  };

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '24px 16px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 26 }}>Leaderboard</h2>
          <p style={{ margin: '4px 0 0', opacity: 0.75 }}>
            Climb the ranks by solving puzzles, exploring courses, and unlocking badges.
          </p>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <span style={{ opacity: 0.75 }}>Your handle:</span>
          <input
            type="text"
            value={playerName}
            maxLength={24}
            onChange={(e) => handleNameChange(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(255,255,255,0.06)',
              color: 'inherit',
            }}
          />
        </label>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        {(['rating', 'puzzles', 'badges'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            className={`btn ${sortBy === tab ? 'btn-primary' : ''}`}
            onClick={() => setSortBy(tab)}
          >
            Sort by {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {entries.map((entry, idx) => (
          <div
            key={entry.id}
            style={{
              padding: '12px 16px',
              borderRadius: 10,
              border: entry.isCurrentUser ? '1px solid rgba(76, 175, 80, 0.7)' : '1px solid rgba(255,255,255,0.12)',
              background: entry.isCurrentUser ? 'rgba(76, 175, 80, 0.12)' : 'rgba(255,255,255,0.03)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontWeight: 700, minWidth: 28, opacity: 0.8 }}>#{idx + 1}</span>
              <span style={{ fontWeight: entry.isCurrentUser ? 700 : 600 }}>
                {entry.name} {entry.isCurrentUser ? '(You)' : ''}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 18, fontSize: 13 }}>
              <span>Rating: <strong>{entry.rating}</strong></span>
              <span>Puzzles: <strong>{entry.puzzlesSolved}</strong></span>
              <span>Badges: <strong>{entry.badges}</strong></span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
