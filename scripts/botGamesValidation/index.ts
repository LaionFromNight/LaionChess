// Wires the parts: runs every validation group and produces the whole report.
// Printing and the exit code are the entry script's job.
import { runTerminalCases } from './terminal';
import { runSelfPlayCases } from './selfPlay';
import { runReplayCases } from './replay';
import { runProfileCases } from './profile';
import type { BotGamesReport, CaseResult } from './types';

export async function validateBotGames(): Promise<BotGamesReport> {
  const groups: CaseResult[][] = [
    runTerminalCases(),
    await runSelfPlayCases(),
    runReplayCases(),
    runProfileCases(),
  ];
  const results = groups.flat();
  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.length - passed;
  return { results, passed, failed };
}
