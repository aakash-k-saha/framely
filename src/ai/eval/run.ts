import { createEditor, type AiService, type Project } from '../../core';
import { CASES, FIXTURES, type Category, type EvalCase } from './cases';

export interface CaseResult {
  id: string;
  category: Category;
  message: string;
  pass: boolean;
  why: string | null;
  reply: string;
  ms: number;
  /** Commands the provider returned, for reading failures. */
  commands: unknown[];
}

export interface EvalReport {
  provider: string;
  total: number;
  passed: number;
  byCategory: Record<string, { passed: number; total: number }>;
  medianMs: number;
  p90Ms: number;
  results: CaseResult[];
}

const clone = (p: Project): Project => JSON.parse(JSON.stringify(p));

/** Runs each case on a fresh copy of its canvas through the same chat path the app uses. */
export async function runEval(ai: AiService, cases: EvalCase[] = CASES, onCase?: (r: CaseResult, i: number) => void): Promise<EvalReport> {
  const results: CaseResult[] = [];
  for (const [i, c] of cases.entries()) {
    const before = clone(FIXTURES[c.fixture]);
    const ed = createEditor(clone(before));
    if (c.selected) ed.select(c.selected);
    let commands: unknown[] = [];
    // Record what the provider said, without changing how the editor uses it.
    const spy: AiService = {
      ...ai,
      status: ai.status,
      onStatus: ai.onStatus,
      parseCommands: async (input) => {
        const r = await ai.parseCommands(input);
        commands = r.commands;
        return r;
      },
    };
    const t0 = Date.now();
    let reply = '';
    let why: string | null;
    try {
      reply = (await ed.chatTurn(spy, c.message)).text;
      why = c.check(before, ed.project, reply);
    } catch (e) {
      why = `error: ${String(e)}`;
    }
    const r: CaseResult = { id: c.id, category: c.category, message: c.message, pass: !why, why, reply, ms: Date.now() - t0, commands };
    results.push(r);
    onCase?.(r, i);
  }
  const byCategory: EvalReport['byCategory'] = {};
  for (const r of results) {
    const b = (byCategory[r.category] ??= { passed: 0, total: 0 });
    b.total++;
    if (r.pass) b.passed++;
  }
  const times = results.map((r) => r.ms).sort((a, b) => a - b);
  const q = (k: number) => times[Math.min(times.length - 1, Math.floor(k * times.length))] ?? 0;
  return { provider: ai.name, total: results.length, passed: results.filter((r) => r.pass).length, byCategory, medianMs: q(0.5), p90Ms: q(0.9), results };
}

export function reportMarkdown(r: EvalReport): string {
  const pct = (a: number, b: number) => `${Math.round((100 * a) / Math.max(1, b))}%`;
  const lines = [
    `# Assistant eval: ${r.provider}`,
    '',
    `**${r.passed} of ${r.total} passed (${pct(r.passed, r.total)})** · median ${r.medianMs} ms · 90th percentile ${r.p90Ms} ms`,
    '',
    '| Category | Passed |',
    '| --- | --- |',
    ...Object.entries(r.byCategory).map(([k, v]) => `| ${k} | ${v.passed} of ${v.total} (${pct(v.passed, v.total)}) |`),
    '',
    '## Failures',
    '',
    ...(r.results.some((x) => !x.pass)
      ? r.results.filter((x) => !x.pass).map((x) => `- **${x.id}** "${x.message}": ${x.why}. Reply: "${x.reply.replace(/\n+/g, ' ').slice(0, 140)}". Commands: \`${JSON.stringify(x.commands).slice(0, 200)}\``)
      : ['None.']),
    '',
  ];
  return lines.join('\n');
}
