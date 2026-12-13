import { describe, expect, it } from 'vitest';
import { createMockAiService } from '../../ai/providers/mock';
import { createEditor, newProject, validateCommands, type Project } from '..';

const photo = (tag: string) => ({ uri: `${tag}.jpg`, width: 800, height: 1000, description: `A ${tag} photo`, tags: [tag] });

function withFrames(): ReturnType<typeof createEditor> {
  const ed = createEditor(newProject());
  ed.run([
    { type: 'add_frame', id: 'a', x: 300, y: 400, width: 400, height: 500, photo: photo('beach') },
    { type: 'add_frame', id: 'b', x: 700, y: 900, width: 400, height: 500, photo: photo('city') },
  ]);
  return ed;
}

describe('validateCommands', () => {
  const p: Project = { ...newProject(), frames: [{ id: 'a', x: 100, y: 100, width: 200, height: 200, rotation: 0, photo: null }] };

  it('accepts valid commands', () => {
    const r = validateCommands([{ type: 'move', id: 'a', x: 500, y: 500 }], p);
    expect(r.errors).toEqual([]);
    expect(r.commands).toHaveLength(1);
  });

  it('rejects unknown types, missing frames and out-of-range values', () => {
    const r = validateCommands(
      [
        { type: 'explode', id: 'a' },
        { type: 'move', id: 'zzz', x: 1, y: 1 },
        { type: 'resize', id: 'a', width: 5, height: 5 },
        { type: 'move', id: 'a', x: 99999, y: 1 },
        { type: 'set_background', color: 'red' },
      ],
      p,
    );
    expect(r.commands).toHaveLength(0);
    expect(r.errors).toHaveLength(5);
  });

  it('rejects anything that is not a list', () => {
    expect(validateCommands({ type: 'move' }, p).errors).toHaveLength(1);
  });
});

describe('editor', () => {
  it('applies a batch as one undo step', () => {
    const ed = withFrames();
    ed.run([
      { type: 'move', id: 'a', x: 540, y: 675 },
      { type: 'rotate', id: 'a', degrees: 30 },
    ]);
    expect(ed.project.frames[0]).toMatchObject({ x: 540, y: 675, rotation: 30 });
    ed.undo();
    expect(ed.project.frames[0]).toMatchObject({ x: 300, y: 400, rotation: 0 });
    ed.redo();
    expect(ed.project.frames[0]).toMatchObject({ x: 540, rotation: 30 });
  });

  it('swaps photos, reorders and deletes', () => {
    const ed = withFrames();
    ed.run([{ type: 'swap', a: 'a', b: 'b' }]);
    expect(ed.project.frames[0].photo?.tags).toEqual(['city']);
    ed.run([{ type: 'reorder', id: 'a', to: 'front' }]);
    expect(ed.project.frames.map((f) => f.id)).toEqual(['b', 'a']);
    ed.run([{ type: 'duplicate', id: 'b', newId: 'b2' }]);
    expect(ed.project.frames.map((f) => f.id)).toEqual(['b', 'b2', 'a']);
    ed.run([{ type: 'delete', id: 'b2' }]);
    ed.run([{ type: 'delete', id: 'a' }]);
    expect(ed.project.frames.map((f) => f.id)).toEqual(['b']);
  });

  it('never applies an invalid command', () => {
    const ed = withFrames();
    const before = ed.project;
    const errors = ed.run([{ type: 'delete', id: 'nope' }]);
    expect(errors).toHaveLength(1);
    expect(ed.project).toBe(before);
    expect(ed.getState().history.past).toHaveLength(1);
  });
});

describe('photos downloaded after a design opens', () => {
  it('fills in the preview on every frame and undo state, without an undo step', () => {
    const ed = createEditor(newProject());
    ed.run([{ type: 'add_frame', id: 'a', x: 300, y: 400, width: 400, height: 500, photo: { id: 'p1', uri: '', thumbUri: 't.jpg', width: 800, height: 1000 } }]);
    ed.run([{ type: 'move_by', id: 'a', dx: 10, dy: 0 }]);
    ed.setPhotoUris({ p1: 'preview.jpg' });
    expect(ed.project.frames[0]!.photo?.uri).toBe('preview.jpg');
    expect(ed.getState().history.past).toHaveLength(2);
    ed.undo();
    expect(ed.project.frames[0]!.photo?.uri).toBe('preview.jpg');
  });
});

describe('chat through the AiService port (mock provider)', () => {
  const ai = createMockAiService();

  it('moves a photo named by its content', async () => {
    const ed = withFrames();
    await ed.chat(ai, 'move the beach photo to the bottom right');
    const a = ed.project.frames.find((f) => f.id === 'a')!;
    expect(a.x).toBeGreaterThan(700);
    expect(a.y).toBeGreaterThan(1000);
  });

  it('understands frame numbers, sizes and swaps', async () => {
    const ed = withFrames();
    await ed.chat(ai, 'make frame 2 bigger');
    expect(ed.project.frames[1].width).toBe(500);
    await ed.chat(ai, 'swap frame 1 and frame 2');
    expect(ed.project.frames[0].photo?.tags).toEqual(['city']);
    await ed.chat(ai, 'delete the last photo');
    expect(ed.project.frames).toHaveLength(1);
  });

  it('says so when it does not understand, and changes nothing', async () => {
    const ed = withFrames();
    const before = ed.project;
    const reply = await ed.chat(ai, 'bake me a cake');
    expect(reply).toMatch(/didn't get that/);
    expect(ed.project).toBe(before);
  });
});

describe('canvas size', () => {
  it('resizes the canvas and keeps frames in the same relative place', () => {
    const ed = withFrames();
    ed.run([{ type: 'set_size', width: 1080, height: 1920 }]);
    expect(ed.project).toMatchObject({ width: 1080, height: 1920 });
    expect(ed.project.frames[0].y).toBeCloseTo((400 * 1920) / 1350);
  });

  it('rejects sizes outside the limits', () => {
    const ed = withFrames();
    expect(ed.run([{ type: 'set_size', width: 100, height: 1920 }])).toHaveLength(1);
    expect(ed.project.width).toBe(1080);
  });

  it('labels ratios', async () => {
    const { ratioLabel } = await import('..');
    expect(ratioLabel(1080, 1350)).toBe('4:5');
    expect(ratioLabel(2000, 1000)).toBe('2:1');
  });
});

describe('text boxes', () => {
  it('adds, styles and resizes text, scaling the type with the box', () => {
    const ed = createEditor(newProject());
    ed.run([{ type: 'add_text', id: 't', content: 'Hello', font: 'display', size: 100, width: 800 }]);
    const t0 = ed.project.frames[0];
    expect(t0.text).toMatchObject({ content: 'Hello', font: 'display', size: 100, align: 'center' });
    ed.run([{ type: 'set_text', id: 't', color: '#FF6A1F', align: 'left' }]);
    expect(ed.project.frames[0].text).toMatchObject({ color: '#FF6A1F', align: 'left' });
    ed.run([{ type: 'resize', id: 't', width: 400, height: 100 }]);
    expect(ed.project.frames[0].text?.size).toBe(50);
    ed.undo();
    expect(ed.project.frames[0].text?.size).toBe(100);
  });

  it('rejects bad text commands', () => {
    const p: Project = { ...newProject(), frames: [{ id: 'a', x: 100, y: 100, width: 200, height: 200, rotation: 0, photo: null }] };
    const r = validateCommands([
      { type: 'add_text', content: '' },
      { type: 'add_text', content: 'x', font: 'comic' },
      { type: 'set_text', id: 'a', color: '#000000' },
      { type: 'add_text', content: 'ok', size: 5 },
    ], p);
    expect(r.commands).toHaveLength(0);
    expect(r.errors).toHaveLength(4);
  });

  it('lets the assistant add text', async () => {
    const ed = createEditor(newProject());
    await ed.chat(createMockAiService(), 'add text "Summer in Rome"');
    expect(ed.project.frames[0].text?.content).toBe('Summer in Rome');
  });
});

describe('templates', () => {
  it('has 10 to 15 layouts per format, all inside the canvas', async () => {
    const { templatesFor, projectFromTemplate } = await import('..');
    for (const list of [templatesFor('portrait'), templatesFor('square'), templatesFor('story')]) {
      expect(list.length).toBeGreaterThanOrEqual(10);
      expect(list.length).toBeLessThanOrEqual(15);
      for (const tpl of list) {
        const p = projectFromTemplate(tpl);
        for (const f of p.frames) {
          expect(f.width).toBeGreaterThanOrEqual(40);
          expect(f.x).toBeGreaterThan(0);
          expect(f.x).toBeLessThan(p.width);
          expect(f.y).toBeGreaterThan(0);
          expect(f.y).toBeLessThan(p.height);
        }
        expect(p.frames.filter((f) => !f.text).every((f) => f.photo === null)).toBe(true);
      }
    }
  });
});

describe('duplicateProject', () => {
  it('copies with a new id and a free "copy" name', async () => {
    const { duplicateProject } = await import('..');
    const p = { ...newProject(), name: 'Trip' };
    const a = duplicateProject(p, ['Trip']);
    expect(a.id).not.toBe(p.id);
    expect(a.name).toBe('Trip copy');
    expect(duplicateProject(a, ['Trip', 'Trip copy']).name).toBe('Trip copy 2');
    expect(duplicateProject(p, ['Trip', 'Trip copy', 'Trip copy 2']).name).toBe('Trip copy 3');
  });
});

describe('snapMove', () => {
  const fr = (id: string, x: number, y: number, w = 200, h = 200, rotation = 0) => ({ id, x, y, width: w, height: h, rotation, photo: null });
  const canvas = { width: 1080, height: 1350 };
  it('snaps edges to the canvas edge and the centre to the canvas centre', async () => {
    const { snapMove } = await import('..');
    expect(snapMove(fr('a', 0, 0), 105, 700, [], canvas, 8)).toEqual({ x: 100, y: 700, guides: { v: [0], h: [] } });
    expect(snapMove(fr('a', 0, 0), 536, 679, [], canvas, 8)).toEqual({ x: 540, y: 675, guides: { v: [540], h: [675] } });
  });
  it('lines up with other frames and leaves far moves alone', async () => {
    const { snapMove } = await import('..');
    const other = fr('b', 400, 400);
    expect(snapMove(fr('a', 0, 0), 603, 300, [other], canvas, 8).x).toBe(600); // left edge to b's right edge (500)
    expect(snapMove(fr('a', 0, 0), 333, 333, [other], canvas, 8)).toEqual({ x: 333, y: 333, guides: { v: [], h: [] } });
  });
  it('uses the rotated bounding box', async () => {
    const { halfExtents } = await import('..');
    const e = halfExtents({ width: 200, height: 100, rotation: 90 });
    expect(Math.round(e.hw)).toBe(50);
    expect(Math.round(e.hh)).toBe(100);
  });
});

describe('layouts from chat ("make it a 3-photo grid")', () => {
  const pic = (i: number) => ({ uri: `p${i}.jpg`, width: 800, height: 1000 });
  const scattered = (n: number) => {
    const ed = createEditor(newProject());
    ed.run(Array.from({ length: n }, (_, i) => ({ type: 'add_frame', id: `f${i + 1}`, x: 150 + i * 180, y: 200 + (i % 2) * 500, width: 300, height: 300, rotation: 7, photo: pic(i + 1) })));
    ed.run([{ type: 'add_text', id: 'title', content: 'Hello' }]);
    return ed;
  };

  it('fills the slots in reading order, as one undo step, and keeps text on top', async () => {
    const ed = scattered(3);
    const steps = ed.getState().history.past.length;
    const reply = await ed.chat(createMockAiService(), 'make it a 3-photo grid');
    expect(reply).toMatch(/^Arranged as “Three columns”\./);
    const boxes = ed.project.frames.filter((f) => !f.text);
    expect(boxes).toHaveLength(3);
    expect(boxes.every((f) => f.rotation === 0 && f.height === 1350)).toBe(true);
    expect(ed.project.frames.at(-1)!.id).toBe('title');
    expect(ed.getState().history.past.length).toBe(steps + 1);
  });

  it('takes extra photos off the canvas, names them, and Undo brings them back', async () => {
    const ed = scattered(5);
    const reply = await ed.chat(createMockAiService(), 'make it a 3 photo grid');
    expect(reply).toMatch(/took the 2 extra photos off the canvas \(photo \d, photo \d\)\. Tap Undo/);
    expect(ed.project.frames.filter((f) => f.photo)).toHaveLength(3);
    ed.undo();
    expect(ed.project.frames.filter((f) => f.photo)).toHaveLength(5);
  });

  it('adds empty frames when there are fewer photos than slots', async () => {
    const ed = scattered(2);
    const reply = await ed.chat(createMockAiService(), 'grid of 4');
    expect(ed.project.frames.filter((f) => !f.text && !f.photo)).toHaveLength(2);
    expect(reply).toMatch(/Tap the empty frames to add photos/);
  });

  it('uses every photo when no count is given, and fits custom canvas sizes', async () => {
    const ed = scattered(4);
    ed.run([{ type: 'set_size', width: 1200, height: 1200 }]);
    await ed.chat(createMockAiService(), 'make it a grid');
    const boxes = ed.project.frames.filter((f) => !f.text);
    expect(boxes).toHaveLength(4);
    expect(boxes.every((f) => f.x - f.width / 2 >= 0 && f.x + f.width / 2 <= 1200)).toBe(true);
  });

  it('rejects impossible counts without changing anything', async () => {
    const ed = scattered(2);
    const errs = ed.run([{ type: 'apply_layout', count: 12 }]);
    expect(errs[0]).toMatch(/1 to 10/);
    expect(ed.project.frames.filter((f) => !f.text)).toHaveLength(2);
  });

  it('puts an AI caption on the canvas where it covers the least, selected', async () => {
    const ed = scattered(2);
    const id = ed.addCaption({ caption: 'Golden hour ✨ #sunset', hashtags: ['#sunset'] });
    const t = ed.project.frames.find((f) => f.id === id)!;
    expect(t.text?.content).toBe('Golden hour');
    expect(t.y).toBeGreaterThan(1000);
    expect(ed.getState().selectedId).toBe(id);
  });
});

describe('layouts for 7 to 10 photos', () => {
  it('builds tidy grids and hero layouts inside the canvas for every count and format', async () => {
    const { generatedLayout } = await import('..');
    for (const [w, h] of [[1080, 1350], [1080, 1080], [1080, 1920], [3240, 1350]]) {
      for (let n = 7; n <= 10; n++) {
        for (const style of ['grid', 'hero'] as const) {
          const t = generatedLayout({ width: w, height: h }, n, style);
          expect(t.slots).toHaveLength(n);
          for (const s of t.slots) {
            expect(s.x - s.w / 2).toBeGreaterThanOrEqual(-1);
            expect(s.x + s.w / 2).toBeLessThanOrEqual(w + 1);
            expect(s.y + s.h / 2).toBeLessThanOrEqual(h + 1);
          }
        }
        const dump = generatedLayout({ width: w, height: h }, n, 'dump');
        expect(dump.slots).toHaveLength(n);
        expect(dump.slots.some((s) => s.r !== 0)).toBe(true);
      }
    }
  });
});

describe('Make it for me', () => {
  const pic = (i: number, tags: string[], w = 800, h = 1000) => ({ uri: `m${i}.jpg`, width: w, height: h, description: `${tags.join(' ')} photo`, tags });
  const loose = () => {
    const ed = createEditor(newProject());
    const sets = [['tulips', 'flowers'], ['portrait', 'woman'], ['lake', 'water'], ['tulips', 'park'], ['cactus'], ['bamboo', 'path']];
    ed.run(sets.map((tags, i) => ({ type: 'add_frame', id: `f${i + 1}`, x: 200 + i * 120, y: 300 + i * 140, width: 360, height: 420, rotation: (i % 3) * 4 - 4, photo: pic(i + 1, tags, i === 2 ? 1200 : 800) })));
    return ed;
  };

  it('arranges every photo, writes the post text, and one Undo restores the loose photos', async () => {
    const { makeItForMe } = await import('..');
    const ed = loose();
    const before = ed.project;
    const steps = ed.getState().history.past.length;
    const r = await makeItForMe(ed, createMockAiService());
    expect(r.ok).toBe(true);
    const boxes = ed.project.frames.filter((f) => !f.text);
    expect(boxes).toHaveLength(6);
    expect(boxes.every((f) => f.rotation === 0)).toBe(true);
    expect(ed.project.post?.caption.length).toBeGreaterThan(3);
    expect(ed.project.post?.hashtags[0]).toMatch(/^#/);
    expect(ed.getState().history.past.length).toBe(steps + 1);
    // The portrait leads (largest or first slot) in the rule-based plan.
    expect(r.plan?.order[0]).toBe(2);
    ed.undo();
    expect(ed.project).toBe(before);
  });

  it('describes unseen photos first, and repairs a broken plan', async () => {
    const { makeItForMe, repairPlan } = await import('..');
    const ed = createEditor(newProject());
    ed.run([1, 2, 3].map((i) => ({ type: 'add_frame', id: `g${i}`, x: 300 * i, y: 500, width: 300, height: 300, photo: { uri: `u${i}.jpg`, width: 800, height: 800 } })));
    const seen: string[] = [];
    const ai = {
      ...createMockAiService(),
      describePhoto: async (uri: string) => { seen.push(uri); return { description: 'A dog', tags: ['dog'] }; },
      planDesign: async () => ({ order: [3, 3, 9], style: 'sideways', caption: 'Hi', hashtags: ['dogs', 'bad tag!'] }) as never,
    };
    const r = await makeItForMe(ed, ai);
    expect(seen).toEqual(['u1.jpg', 'u2.jpg', 'u3.jpg']);
    expect(r.plan).toEqual({ order: [3, 1, 2], style: 'hero', caption: 'Hi', hashtags: ['#dogs', '#badtag'] });
    expect(repairPlan(null, 2)).toMatchObject({ order: [1, 2], caption: '', hashtags: [] });
  });

  it('needs 2 to 10 photos, and works from chat', async () => {
    const { makeItForMe } = await import('..');
    const one = createEditor(newProject());
    one.run([{ type: 'add_frame', photo: pic(1, ['x']) }]);
    expect((await makeItForMe(one, createMockAiService())).ok).toBe(false);
    const ed = loose();
    const reply = await ed.chat(createMockAiService(), 'make it for me');
    expect(reply).toMatch(/^Arranged 6 photos as a grid/);
  });
});
