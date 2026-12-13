import { isAiUnavailable, type AiService, type DesignPlan, type DesignPlanInput } from './ai';
import { LAYOUT_STYLES, MAX_LAYOUT_PHOTOS } from './layout';
import { newId } from './ids';
import { newProject, type Editor } from './store';
import type { Frame, Photo, Project } from './types';

export const MAGIC_MIN = 2;
export const MAGIC_MAX = MAX_LAYOUT_PHOTOS;

/** Checks the AI's plan and repairs what it can: a bad order falls back to the photos' own order. */
export function repairPlan(plan: Partial<DesignPlan> | null | undefined, count: number): DesignPlan {
  const order = Array.isArray(plan?.order) ? plan!.order.filter((n) => Number.isInteger(n) && n >= 1 && n <= count) : [];
  const unique = [...new Set(order)];
  const full = [...unique, ...Array.from({ length: count }, (_, i) => i + 1).filter((n) => !unique.includes(n))];
  const style = LAYOUT_STYLES.includes(plan?.style as never) ? (plan!.style as DesignPlan['style']) : count <= 5 ? 'hero' : 'grid';
  const caption = typeof plan?.caption === 'string' ? plan.caption.trim().slice(0, 400) : '';
  const hashtags = (Array.isArray(plan?.hashtags) ? plan!.hashtags : [])
    .filter((h): h is string => typeof h === 'string')
    .map((h) => `#${h.replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '')}`)
    .filter((h) => h.length > 1)
    .slice(0, 10);
  const background = typeof plan?.background === 'string' && /^#[0-9a-f]{6}$/i.test(plan.background) ? plan.background : undefined;
  return { order: full, style, caption, hashtags, ...(background ? { background } : {}) };
}

/**
 * One tap: the AI looks at every photo on the canvas (describing any it has not seen), picks a
 * layout, the photo order, a caption and hashtags, and the design is rearranged as ONE undo step.
 * Text boxes are left alone. Returns a short summary for the UI.
 * When the AI can't run it throws AiUnavailableError: there is no layout made by built-in rules (PRD 5.10).
 */
export async function makeItForMe(
  editor: Editor,
  ai: AiService,
  opts: { prompt?: string; onProgress?: (step: string) => void } = {},
): Promise<{ ok: boolean; summary: string; plan?: DesignPlan }> {
  const say = opts.onProgress ?? (() => {});
  const photos = () => editor.project.frames.filter((f) => f.photo && !f.text);
  const list = photos();
  if (list.length < MAGIC_MIN) return { ok: false, summary: `Add at least ${MAGIC_MIN} photos first.` };
  if (list.length > MAGIC_MAX) return { ok: false, summary: `That's ${list.length} photos. Make it for me works with up to ${MAGIC_MAX}; remove a few and try again.` };

  // 1. Make sure the AI knows what is in each photo.
  const unseen = list.filter((f) => !f.photo!.description);
  for (const [i, f] of unseen.entries()) {
    say(`Looking at your photos (${i + 1} of ${unseen.length})`);
    try {
      editor.annotatePhoto(f.photo!.uri, await ai.describePhoto(f.photo!.uri));
    } catch (e) {
      if (isAiUnavailable(e)) throw e;
      /* a photo the model read but answered badly about still gets placed */
    }
  }

  // 2. Ask for a plan.
  say('Choosing a layout and writing a caption');
  const frames = photos();
  const input: DesignPlanInput = {
    canvas: { width: editor.project.width, height: editor.project.height, ...((editor.project.slides ?? 1) > 1 ? { slides: editor.project.slides } : {}) },
    prompt: opts.prompt,
    photos: frames.map((f, i) => {
      const r = f.photo!.width / Math.max(1, f.photo!.height);
      return { n: i + 1, description: f.photo!.description, tags: f.photo!.tags, shape: r > 1.15 ? 'landscape' : r < 0.87 ? 'portrait' : 'square' };
    }),
  };
  const plan = repairPlan(await ai.planDesign(input), frames.length);

  // 3. Apply it as one step.
  const errors = editor.run([
    { type: 'apply_layout', count: frames.length, style: plan.style, order: plan.order.map((n) => frames[n - 1].id) },
    ...(plan.background ? [{ type: 'set_background', color: plan.background }] : []),
    ...(plan.caption ? [{ type: 'set_post', caption: plan.caption, hashtags: plan.hashtags }] : []),
  ]);
  if (errors.length) return { ok: false, summary: `I couldn't arrange these: ${errors[0]}`, plan };
  const kind = { grid: 'a grid', hero: 'a hero layout', columns: 'columns', rows: 'rows', collage: 'a collage' }[plan.style];
  return { ok: true, summary: `Arranged ${frames.length} photos as ${kind}${plan.caption ? ' and wrote a caption (it is on Export, ready to copy)' : ''}. Tap Undo to go back.`, plan };
}

/** "Make it for me", "arrange everything for me", "do it for me": the one-tap flow, from chat. */
export function isMagicRequest(message: string): boolean {
  return /\b(make|design|arrange|lay|do|style) (it|this|everything|them|it all|the whole thing)( out)? for me\b|\bauto[- ]?(arrange|layout|design)\b|\bmagic\b/i.test(message);
}

/** A new design with the photos dropped in loosely (a casual cascade), ready for "Make it for me". */
export function projectWithPhotos(photos: Photo[], width = 1080, height = 1350, name = 'Untitled'): Project {
  const p = newProject(width, height, name);
  const cols = photos.length <= 4 ? 2 : 3;
  const cell = width / cols;
  const frames: Frame[] = photos.map((ph, i) => {
    const w = cell * 0.95;
    const h = Math.min(height * 0.45, w * (ph.height / Math.max(1, ph.width)));
    const rowsN = Math.ceil(photos.length / cols);
    return {
      id: newId('f'),
      x: Math.round(cell * (i % cols) + cell / 2),
      y: Math.round((height / (rowsN + 1)) * (Math.floor(i / cols) + 1)),
      width: Math.round(w),
      height: Math.round(h),
      rotation: ((i * 7) % 11) - 5,
      photo: ph,
    };
  });
  return { ...p, frames };
}
