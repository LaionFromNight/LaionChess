import React, { useMemo, useState } from 'react';
import {
  computeStandings,
  loadTournament,
  resetTournament,
  saveTournament,
  simulateBotResult,
  type MatchResult,
  type Tournament,
} from '../tournaments';

export const TournamentView: React.FC = () => {
  const [tournament, setTournament] = useState<Tournament>(() => loadTournament());

  const standings = useMemo(() => computeStandings(tournament), [tournament]);
  const playerMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of tournament.players) map.set(p.id, p.name);
    return map;
  }, [tournament.players]);

  const currentMatches = tournament.rounds[tournament.currentRound] ?? [];
  const isFinished = tournament.currentRound >= tournament.rounds.length;

  const recordHumanResult = (matchId: string, result: Exclude<MatchResult, 'pending'>) => {
    const nextRounds = tournament.rounds.map((round, rIdx) => {
      if (rIdx !== tournament.currentRound) return round;
      return round.map((m) => {
        if (m.id === matchId) return { ...m, result };
        if (m.result === 'pending') return { ...m, result: simulateBotResult() };
        return m;
      });
    });

    const allDone = nextRounds[tournament.currentRound]?.every((m) => m.result !== 'pending');
    const updated: Tournament = {
      ...tournament,
      rounds: nextRounds,
      currentRound: allDone ? tournament.currentRound + 1 : tournament.currentRound,
    };
    saveTournament(updated);
    setTournament(updated);
  };

  const handleReset = () => {
    setTournament(resetTournament());
  };

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '24px 16px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 26 }}>{tournament.name}</h2>
          <p style={{ margin: '4px 0 0', opacity: 0.75 }}>
            {isFinished
              ? `Tournament complete! Winner: ${standings[0]?.player.name ?? '—'}`
              : `Round ${tournament.currentRound + 1} of ${tournament.rounds.length}`}
          </p>
        </div>
        <button type="button" className="btn" onClick={handleReset}>
          New Tournament
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
        <div style={{ padding: 16, borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.03)' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 17 }}>Standings</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {standings.map((s, idx) => (
              <div
                key={s.player.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: s.player.isHuman ? 'rgba(76, 175, 80, 0.14)' : 'rgba(255,255,255,0.03)',
                }}
              >
                <span>
                  #{idx + 1} <strong>{s.player.name}</strong> ({s.player.rating})
                </span>
                <span>
                  <strong>{s.points}</strong> pts ({s.played})
                </span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ padding: 16, borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.03)' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 17 }}>
            {isFinished ? 'Final Round' : `Round ${tournament.currentRound + 1} Pairings`}
          </h3>
          {isFinished ? (
            <p style={{ margin: 0, opacity: 0.8 }}>
              All rounds finished. Start a new tournament anytime!
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {currentMatches.map((m) => {
                const whiteName = playerMap.get(m.whiteId) ?? m.whiteId;
                const blackName = playerMap.get(m.blackId) ?? m.blackId;
                const involvesHuman = m.whiteId === 'human' || m.blackId === 'human';
                return (
                  <div key={m.id} style={{ padding: 12, borderRadius: 8, border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div style={{ fontWeight: 600, marginBottom: 8 }}>
                      {whiteName} vs {blackName}
                    </div>
                    {m.result !== 'pending' ? (
                      <div style={{ fontSize: 13, opacity: 0.8 }}>Result: {m.result}</div>
                    ) : involvesHuman ? (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => recordHumanResult(m.id, '1-0')}>
                          1-0 (White)
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => recordHumanResult(m.id, '1/2-1/2')}>
                          ½-½ (Draw)
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => recordHumanResult(m.id, '0-1')}>
                          0-1 (Black)
                        </button>
                      </div>
                    ) : (
                      <div style={{ fontSize: 13, opacity: 0.7 }}>Pending (auto-simulated on your result)</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
