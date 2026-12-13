import { describe, expect, it } from 'vitest';
import { decodeLayout, encodeLayout, layoutCodeFrom, layoutLink, newCarousel, newProject, projectFromTemplate, templatesFor, type Project } from '..';

describe('share layout', () => {
  const design = (): Project => {
    const p = projectFromTemplate(templatesFor('portrait')[2]);
    p.frames.push({ id: 't1', x: 540, y: 120, width: 800, height: 80, rotation: -3, photo: null, text: { content: 'Sunday ☕ in Pune — “ok”', font: 'hand', size: 64, color: '#1c1c1e', align: 'center' } });
    p.frames[0] = { ...p.frames[0], photo: { uri: 'file:///secret/me.jpg', width: 800, height: 1000, description: 'private' } };
    return p;
  };

  it('round-trips the layout without any photo', () => {
    const p = design();
    const code = encodeLayout(p);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(code).not.toContain('secret');
    const back = decodeLayout(code)!;
    expect(back.frames).toHaveLength(p.frames.length);
    expect(back.frames.every((f) => f.photo === null)).toBe(true);
    expect(back.background).toBe(p.background.toLowerCase());
    expect(back.frames.find((f) => f.text)?.text).toMatchObject({ content: 'Sunday ☕ in Pune — “ok”', font: 'hand', size: 64, align: 'center' });
    expect(JSON.stringify(back)).not.toContain('secret');
  });

  it('reads both link forms and keeps the code after #', () => {
    const p = newCarousel(3);
    const link = layoutLink(p);
    expect(link.startsWith('https://framely.app/l/#')).toBe(true);
    const code = layoutCodeFrom(link)!;
    expect(decodeLayout(code)?.slides).toBe(3);
    expect(layoutCodeFrom(`framely://layout#${code}`)).toBe(code);
    expect(layoutCodeFrom('https://evil.example/l/#abcdefghij')).toBeNull();
  });

  it('refuses broken or oversized codes', () => {
    expect(decodeLayout('not-a-code')).toBeNull();
    expect(decodeLayout(encodeLayout({ ...newProject(), width: 99999 }))).toBeNull();
    const many = newProject();
    many.frames = Array.from({ length: 40 }, (_, i) => ({ id: `f${i}`, x: 10, y: 10, width: 50, height: 50, rotation: 0, photo: null }));
    expect(decodeLayout(encodeLayout(many))!.frames).toHaveLength(30);
  });
});
