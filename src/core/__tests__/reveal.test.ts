import { describe, expect, it } from 'vitest';
import { projectFromTemplate, REVEAL_STYLES, revealPlayer, revealAt, revealCues, revealFrameCount, revealHero, templatesFor, REVEAL_SECONDS } from '..';

const design = () => {
  const p = projectFromTemplate(templatesFor('portrait').find((t) => t.texts.length && t.slots.length >= 2) ?? templatesFor('portrait')[3]);
  p.frames = p.frames.map((f, i) => (f.text ? f : { ...f, photo: { uri: `p${i}.jpg`, width: 800, height: 1000 } }));
  return p;
};

describe('before and after reveal', () => {
  it('starts on the main photo, full screen, alone', () => {
    const p = design();
    const hero = revealHero(p)!;
    const start = revealAt(p, 0);
    expect(start).toHaveLength(1);
    expect(start[0].frame).toMatchObject({ id: hero.id, x: p.width / 2, y: p.height / 2, width: p.width, height: p.height, rotation: 0 });
  });

  it('ends exactly on the finished design', () => {
    const p = design();
    const end = revealAt(p, REVEAL_SECONDS);
    expect(end.map((l) => l.frame.id)).toEqual(p.frames.map((f) => f.id));
    end.forEach((l, i) => {
      expect(l.opacity).toBe(1);
      expect(l.reveal).toBeCloseTo(1);
      expect(l.frame.x).toBeCloseTo(p.frames[i].x);
      expect(l.frame.y).toBeCloseTo(p.frames[i].y);
      expect(l.frame.width).toBeCloseTo(p.frames[i].width);
    });
  });

  it('brings layers in one after another, text written last, all done with time to spare', () => {
    const p = design();
    const cues = revealCues(p);
    expect(cues[0].preset).toBe('shrink');
    const text = cues.find((c) => c.preset === 'write');
    if (text) expect(text.start).toBeGreaterThanOrEqual(Math.max(...cues.filter((c) => c.preset !== 'write').map((c) => c.start)));
    for (const c of cues) expect(c.start + c.dur).toBeLessThanOrEqual(REVEAL_SECONDS - 0.3);
    expect(revealFrameCount()).toBe(180);
  });

  it('copes with many layers and with no photos', () => {
    const p = design();
    p.frames = Array.from({ length: 20 }, (_, i) => ({ id: `f${i}`, x: 100 + i * 40, y: 300, width: 200, height: 200, rotation: 0, photo: { uri: 'x', width: 1, height: 1 } }));
    for (const c of revealCues(p)) expect(c.start + c.dur).toBeLessThanOrEqual(REVEAL_SECONDS);
    const textOnly = { ...p, frames: [{ id: 't', x: 540, y: 600, width: 800, height: 100, rotation: 0, photo: null, text: { content: 'hi', font: 'modern' as const, size: 60, color: '#000000', align: 'center' as const } }] };
    expect(revealAt(textOnly, 0)).toHaveLength(0);
    expect(revealAt(textOnly, REVEAL_SECONDS)[0].reveal).toBeCloseTo(1);
  });
});

describe('reveal styles', () => {
  const p = design();

  it('every style ends on the finished design', () => {
    for (const { id } of REVEAL_STYLES) {
      const end = revealPlayer(p, id)(REVEAL_SECONDS - 1.1);
      const real = end.filter((l) => !l.cover);
      expect(end.every((l) => !l.cover), id).toBe(true);
      expect(real.map((l) => l.frame.id), id).toEqual(p.frames.map((f) => f.id));
      for (const l of real) {
        const f = p.frames.find((x) => x.id === l.frame.id)!;
        expect(l.opacity, id).toBeCloseTo(1);
        expect(l.frame.x, id).toBeCloseTo(f.x);
        expect(l.frame.width, id).toBeCloseTo(f.width);
        expect(l.frame.rotation, id).toBeCloseTo(f.rotation);
      }
    }
  });

  it('the photo-first styles start on a photo that fills the canvas', () => {
    for (const id of ['fade', 'swipe', 'slideshow'] as const) {
      const top = revealPlayer(p, id)(0.3).at(-1)!;
      expect(top.frame.width, id).toBeCloseTo(p.width);
      expect(top.frame.height, id).toBeCloseTo(p.height);
      expect(top.frame.rotation, id).toBe(0);
    }
    const hero = revealHero(p)!;
    const zoomed = revealPlayer(p, 'zoom')(0).find((l) => l.frame.id === hero.id)!;
    expect(Math.min(zoomed.frame.width / p.width, zoomed.frame.height / p.height)).toBeGreaterThanOrEqual(0.999);
  });
});
