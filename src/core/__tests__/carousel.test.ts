import { describe, expect, it } from 'vitest';
import { carouselLayout, createEditor, newCarousel, seams, snapMove, toSnapshot, validateCommands, type Photo } from '..';

const photo = (k: number): Photo => ({ uri: `p${k}.jpg`, width: 800, height: 1000 });

describe('seamless carousels', () => {
  it('makes a wide canvas of N slides', () => {
    const p = newCarousel(5, 'portrait');
    expect(p).toMatchObject({ width: 5400, height: 1350, slides: 5 });
    expect(seams(p)).toEqual([1080, 2160, 3240, 4320]);
    expect(newCarousel(30).slides).toBe(10);
  });

  it('changes slides as one undo step and refuses set_size', () => {
    const ed = createEditor(newCarousel(3));
    expect(ed.run([{ type: 'set_slides', count: 6, height: 1080 }])).toEqual([]);
    expect(ed.project).toMatchObject({ width: 6480, height: 1080, slides: 6 });
    ed.undo();
    expect(ed.project.slides).toBe(3);
    expect(validateCommands([{ type: 'set_size', width: 1080, height: 1080 }], ed.project).errors[0]).toMatch(/carousel/);
    expect(validateCommands([{ type: 'set_slides', count: 11 }], ed.project).errors[0]).toMatch(/2 to 10/);
  });

  it('puts a print across every seam, in left-to-right order', () => {
    const p = newCarousel(4);
    const t = carouselLayout(p, 6, 'collage');
    expect(t.slots).toHaveLength(6);
    for (const x of seams(p)) expect(t.slots.some((s) => s.x - s.w / 2 < x && s.x + s.w / 2 > x)).toBe(true);
    expect(t.slots.map((s) => s.x)).toEqual([...t.slots.map((s) => s.x)].sort((a, b) => a - b));
  });

  it('uses a panorama grid when there are many photos', () => {
    const t = carouselLayout(newCarousel(2), 8, 'grid');
    expect(t.slots).toHaveLength(8);
    expect(t.id).toMatch(/grid/);
  });

  it('apply_layout fills a carousel left to right', () => {
    const ed = createEditor(newCarousel(3));
    ed.run([0, 1, 2, 3, 4].map((k) => ({ type: 'add_frame', photo: photo(k), x: 3000 - k * 500, y: 600, width: 300, height: 400 })));
    expect(ed.run([{ type: 'apply_layout', style: 'collage' }])).toEqual([]);
    const xs = ed.project.frames.map((f) => f.x);
    // the photo that was furthest left (p4) is placed first
    const first = ed.project.frames.find((f) => f.photo?.uri === 'p4.jpg')!;
    expect(first.x).toBe(Math.min(...xs));
  });

  it('snaps to seams and tells the AI about slides', () => {
    const p = newCarousel(3);
    const s = snapMove({ id: 'a', width: 200, height: 200, rotation: 0 }, 1085, 500, [], p, 10);
    expect(s.guides.v).toContain(1080);
    const snap = toSnapshot({ ...p, frames: [{ id: 'f', x: 1500, y: 200, width: 100, height: 100, rotation: 0, photo: null }] });
    expect(snap.canvas.slides).toBe(3);
    expect(snap.frames[0].where).toMatch(/^slide 2/);
  });
});
