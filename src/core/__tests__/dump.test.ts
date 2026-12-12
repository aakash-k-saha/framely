import { describe, expect, it } from 'vitest';
import { applyCommands, createEditor, dumpCommands, dumpRequest, dumpSpan, newProject, pickForDump, type AiService, validateCommands } from '..';

const ph = (k: number) => ({ uri: `p${k}.jpg`, width: k % 2 ? 1000 : 800, height: 1000 });

describe('photo dump', () => {
  it('reads the request', () => {
    expect(dumpRequest('make a photo dump from my weekend')).toBe('weekend');
    expect(dumpRequest('Photo dump of this month please')).toBe('month');
    expect(dumpRequest('dump the last 7 days')).toBe('week');
    expect(dumpRequest('make it a grid')).toBeNull();
  });

  it('finds the latest weekend', () => {
    const wed = new Date(2026, 11, 9, 15); // Wednesday 9 Dec 2026
    const s = dumpSpan('weekend', wed);
    expect(new Date(s.from).getDate()).toBe(5); // Saturday 5 Dec
    expect(s.to - s.from).toBe(2 * 24 * 3600 * 1000);
    const sun = new Date(2026, 11, 13, 10);
    expect(new Date(dumpSpan('weekend', sun).from).getDate()).toBe(12);
  });

  it('spreads picks over time and skips bursts', () => {
    const items = Array.from({ length: 60 }, (_, i) => ({ id: i, time: i * 60_000 }));
    items.push({ id: 99, time: 5 }); // a burst shot right after the first
    const picked = pickForDump(items, 10);
    expect(picked).toHaveLength(10);
    expect(picked.map((p) => p.id)).not.toContain(99);
    expect(picked[0].time).toBeLessThan(picked[9].time);
    expect(picked[9].time - picked[0].time).toBeGreaterThan(45 * 60_000);
  });

  it('builds a valid dump with a title as one step', () => {
    const p = newProject();
    const cmds = dumpCommands(p, [1, 2, 3, 4, 5, 6, 7].map(ph), 'weekend dump');
    expect(validateCommands(cmds, p).errors).toEqual([]);
    const out = applyCommands(p, cmds);
    expect(out.frames.filter((f) => f.photo)).toHaveLength(7);
    expect(out.frames.find((f) => f.text)?.text?.content).toBe('weekend dump');
    // prints keep their photo's shape
    for (const f of out.frames.filter((x) => x.photo)) expect(Math.abs(f.width / f.height - f.photo!.width / f.photo!.height)).toBeLessThan(0.02);
  });

  it('chat hands a dump request to the app', async () => {
    const ed = createEditor(newProject());
    const reply = await ed.chatTurn({} as AiService, 'make a photo dump from my weekend');
    expect(reply.action).toEqual({ type: 'photo_dump', range: 'weekend' });
  });
});
