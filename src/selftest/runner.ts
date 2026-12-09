import type { CheckDef, SelfTestContext } from '../app/types';
import type { SelfTestResult } from '../platform/types';

/** Runs every check in order. A thrown error fails that check only. */
export async function runChecks(list: CheckDef[], ctx: SelfTestContext): Promise<SelfTestResult[]> {
  const results: SelfTestResult[] = [];
  for (const check of list) {
    try {
      const detail = await check.run(ctx);
      results.push({ name: check.name, pass: true, detail: typeof detail === 'string' ? detail : '' });
    } catch (e) {
      results.push({ name: check.name, pass: false, detail: e instanceof Error ? e.message : String(e) });
    }
  }
  return results;
}
