import type { MatchResult, Tournament, TournamentMatch, TournamentPlayer, TournamentStanding } from './types';

export function createRoundRobinTournament(name: string, humanName: string): Tournament {
  const players: TournamentPlayer[] = [
    { id: 'human', name: humanName || 'You', rating: 1200, isHuman: true },
    { id: 'bot-1', name: 'MorphyBot', rating: 1150 },
    { id: 'bot-2', name: 'CapablancaBot', rating: 1320 },
    { id: 'bot-3', name: 'TalBot', rating: 1450 },
  ];

  const rounds: TournamentMatch[][] = [
    [
      { id: 'r1-m1', whiteId: 'human', blackId: 'bot-1', result: 'pending' },
      { id: 'r1-m2', whiteId: 'bot-2', blackId: 'bot-3', result: 'pending' },
    ],
    [
      { id: 'r2-m1', whiteId: 'bot-2', blackId: 'human', result: 'pending' },
      { id: 'r2-m2', whiteId: 'bot-3', blackId: 'bot-1', result: 'pending' },
    ],
    [
      { id: 'r3-m1', whiteId: 'human', blackId: 'bot-3', result: 'pending' },
      { id: 'r3-m2', whiteId: 'bot-1', blackId: 'bot-2', result: 'pending' },
    ],
  ];

  return {
    id: `tourney-${Date.now()}`,
    name,
    players,
    rounds,
    currentRound: 0,
    createdAt: new Date().toISOString(),
  };
}

export function simulateBotResult(): Exclude<MatchResult, 'pending'> {
  const r = Math.random();
  if (r < 0.4) return '1-0';
  if (r < 0.8) return '0-1';
  return '1/2-1/2';
}

export function computeStandings(tournament: Tournament): TournamentStanding[] {
  const map = new Map<string, TournamentStanding>();
  for (const p of tournament.players) {
    map.set(p.id, { player: p, points: 0, played: 0 });
  }

  for (const round of tournament.rounds) {
    for (const m of round) {
      if (m.result === 'pending') continue;
      const w = map.get(m.whiteId);
      const b = map.get(m.blackId);
      if (!w || !b) continue;
      w.played += 1;
      b.played += 1;
      if (m.result === '1-0') w.points += 1;
      else if (m.result === '0-1') b.points += 1;
      else {
        w.points += 0.5;
        b.points += 0.5;
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => b.points - a.points || b.player.rating - a.player.rating);
}
