import { describe, expect, it, vi } from 'vitest';

vi.mock('llama.rn', () => ({ initLlama: vi.fn() }));

import { CASES, FIXTURES, HELD_OUT } from '../eval/cases';
import { reportMarkdown, runEval } from '../eval/run';
import { createMockAiService } from '../providers/mock';
import { validateCommands } from '../../core';

describe('assistant eval set', () => {
  it('is well formed: unique ids, every fixture valid, every category covered', () => {
    const ids = [...CASES, ...HELD_OUT].map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(CASES.length).toBeGreaterThanOrEqual(45);
    for (const p of Object.values(FIXTURES)) expect(validateCommands([], p).errors).toEqual([]);
    expect(new Set(CASES.map((c) => c.category)).size).toBe(11);
  });

  it('each check fails when nothing happens, except the "unclear" ones', async () => {
    // A provider that never changes anything must fail every case that asks for a change,
    // so a check cannot pass by accident.
    const idle = { ...createMockAiService(), parseCommands: async () => ({ reply: 'ok', commands: [] }) };
    const r = await runEval(idle, [...CASES, ...HELD_OUT]);
    const wrong = r.results.filter((x) => (x.category === 'unclear') !== x.pass).map((x) => x.id);
    expect(wrong).toEqual([]);
  });

  it('scores the built-in rules (baseline for the real model)', async () => {
    const r = await runEval(createMockAiService());
    console.log(reportMarkdown(r));
    // The rules are the floor the model has to beat; this catches regressions in them.
    expect(r.passed / r.total).toBeGreaterThanOrEqual(0.9);
  });

  it('scores the built-in rules on the held-out phrasings (not tuned against)', async () => {
    const r = await runEval(createMockAiService(), HELD_OUT);
    console.log(reportMarkdown(r));
    expect(r.total).toBe(HELD_OUT.length);
  });
});
