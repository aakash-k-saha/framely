import { describe, expect, it } from 'vitest';
import { endsLabel, livePacks, packStatus, pastPacks, projectFromTemplate, coreContent, upcomingPacks } from '..';

const at = (s: string) => new Date(s).getTime();

describe('trend packs', () => {
  it('shows each pack only in its window', () => {
    const now = at('2026-12-12T10:00:00');
    expect(livePacks(now).map((p) => p.id)).toEqual(['christmas-2026', 'year-2026']);
    expect(pastPacks(now).map((p) => p.id)).toEqual(['diwali-2026']);
    expect(upcomingPacks(now).map((p) => p.id)).toContain('holi-2027');
    const ny = coreContent().packs.find((p) => p.id === 'newyear-2027')!;
    expect(packStatus(ny, at('2026-12-25T23:00:00'))).toBe('upcoming');
    expect(packStatus(ny, at('2026-12-26T00:00:01'))).toBe('live');
    expect(packStatus(ny, at('2027-01-08T23:00:00'))).toBe('live');
    expect(packStatus(ny, at('2027-01-09T00:00:01'))).toBe('past');
    expect(endsLabel(ny, at('2027-01-02T09:00:00'))).toBe('Until Jan 8');
  });

  it('every template fits its canvas and opens as a design', () => {
    for (const pack of coreContent().packs) for (const t of pack.templates) {
      expect(t.slots.length).toBeGreaterThan(0);
      for (const s of t.slots) {
        expect(s.x - s.w / 2).toBeGreaterThanOrEqual(-1);
        expect(s.y + s.h / 2).toBeLessThanOrEqual(t.height + 1);
      }
      const p = projectFromTemplate(t);
      expect(p.frames.filter((f) => f.text)).toHaveLength(t.texts.length);
    }
  });
});
