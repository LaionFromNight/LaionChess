// Tiny assertion harness for the bot-game validation cases. A case is a function
// that throws on failure; check/checkAsync turn it into a CaseResult.
import type { CaseResult, Group } from './types';

export function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

export function assertEq<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function detailOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function check(group: Group, name: string, fn: () => void): CaseResult {
  try {
    fn();
    return { group, name, status: 'PASS' };
  } catch (e) {
    return { group, name, status: 'FAIL', detail: detailOf(e) };
  }
}

export async function checkAsync(group: Group, name: string, fn: () => Promise<void>): Promise<CaseResult> {
  try {
    await fn();
    return { group, name, status: 'PASS' };
  } catch (e) {
    return { group, name, status: 'FAIL', detail: detailOf(e) };
  }
}
