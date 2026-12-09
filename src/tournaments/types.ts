export type MatchResult = '1-0' | '0-1' | '1/2-1/2' | 'pending';

export interface TournamentPlayer {
  id: string;
  name: string;
  rating: number;
  isHuman?: boolean;
}

export interface TournamentMatch {
  id: string;
  whiteId: string;
  blackId: string;
  result: MatchResult;
}

export interface Tournament {
  id: string;
  name: string;
  players: TournamentPlayer[];
  rounds: TournamentMatch[][];
  currentRound: number;
  createdAt: string;
}

export interface TournamentStanding {
  player: TournamentPlayer;
  points: number;
  played: number;
}
