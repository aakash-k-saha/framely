import { describe, expect, it } from 'vitest';
import { recapDue, recapFor, recapFormat, recapProject, resizeRecap } from '..';

const ph = (k: number) => ({ uri: `p${k}.jpg`, width: 800, height: 1000 });

describe('monthly recap', () => {
  it('covers last month and is made once, early in the month', () => {
    const r = recapFor(new Date(2027, 0, 1, 8));
    expect(r.key).toBe('2026-12');
    expect(r.title).toBe('december in photos');
    expect(new Date(r.from).getDate()).toBe(1);
    expect(new Date(r.to).getMonth()).toBe(11);
    expect(recapDue(new Date(2027, 0, 1, 5))).toBe(false);
    expect(recapDue(new Date(2027, 0, 1, 8))).toBe(true);
    expect(recapDue(new Date(2027, 0, 1, 8), '2026-12')).toBe(false);
    expect(recapDue(new Date(2027, 0, 20))).toBe(false);
  });

  it('is a story by default and switches to a post with the same photos', () => {
    const story = recapProject([1, 2, 3, 4, 5].map(ph), 'november in photos', 'story', 'November recap');
    expect(story.height).toBe(1920);
    expect(recapFormat(story)).toBe('story');
    const post = resizeRecap(story, 'post');
    expect(post.id).toBe(story.id);
    expect(post.height).toBe(1350);
    expect(post.frames.filter((f) => f.photo)).toHaveLength(5);
    expect(post.frames.find((f) => f.text)?.text?.content).toBe('november in photos');
  });
});
