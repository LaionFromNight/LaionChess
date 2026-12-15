// Shared contract between the bot-game validation parts. One shape, typed once.

/** Test groupings, so a failure says which part of the feature broke. */
export type Group = 'terminal' | 'settlement' | 'self-play' | 'replay' | 'profile';

/** Outcome of one check. */
export interface CaseResult {
  group: Group;
  name: string;
  status: 'PASS' | 'FAIL';
  /** Failure reason (set only when status is FAIL). */
  detail?: string;
}

/** The whole run. */
export interface BotGamesReport {
  results: CaseResult[];
  passed: number;
  failed: number;
}
