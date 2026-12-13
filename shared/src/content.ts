import { z } from 'zod';

/**
 * Content releases (PRD 7.4): templates, trend packs, size presets, colours, feature flags and the AI's
 * prompts and settings, published as one versioned release. The app loads the current release at start
 * and when it comes back to the foreground, and keeps it in memory only.
 */

const num = z.number().finite();
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const TEXT_FONT_IDS = ['modern', 'editorial', 'hand', 'display'] as const;
export const LAYOUT_STYLE_IDS = ['grid', 'hero', 'columns', 'rows', 'collage'] as const;
export const TEMPLATE_FORMAT_IDS = ['portrait', 'square', 'story'] as const;

export const TemplateFormatInfo = z.object({
  id: z.enum(TEMPLATE_FORMAT_IDS),
  label: z.string().min(1).max(40),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const TemplateSlot = z.object({ x: num, y: num, w: num.positive(), h: num.positive(), r: num.optional() });

export const TemplateText = z.object({
  content: z.string().max(400),
  font: z.enum(TEXT_FONT_IDS),
  size: num.positive(),
  color: hex,
  /** Centre y. */
  y: num,
  x: num.optional(),
  width: num.positive().optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
});

export const Template = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(60),
  format: z.enum(TEMPLATE_FORMAT_IDS),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  background: hex,
  slots: z.array(TemplateSlot).max(20),
  texts: z.array(TemplateText).max(10),
});
export type Template = z.infer<typeof Template>;

export const TrendPack = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(60),
  /** Short line under the name on Home and in the notification. */
  blurb: z.string().max(120),
  /** Local dates, inclusive. */
  from: day,
  to: day,
  templates: z.array(Template).min(1).max(20),
});
export type TrendPack = z.infer<typeof TrendPack>;

export const SizePreset = z.object({
  id: z.string().min(1).max(40),
  name: z.string().min(1).max(40),
  ratio: z.string().min(1).max(10),
  width: z.number().int().min(320).max(4096),
  height: z.number().int().min(320).max(4096),
});
export type SizePreset = z.infer<typeof SizePreset>;

/** The AI's settings and prompt text for one model; the app uses the one for the model it ships with. */
export const AiProfile = z.object({
  /** The model these prompts were tested with, as the app names it (src/ai/config.ts `name`). */
  model: z.string().min(1).max(120),
  settings: z.object({
    temperature: num.min(0).max(2),
    captionTemperature: num.min(0).max(2),
    planTemperature: num.min(0).max(2),
    maxReplyTokens: z.number().int().min(16).max(4096),
    describeTokens: z.number().int().min(16).max(1024),
    captionTokens: z.number().int().min(16).max(1024),
    planTokens: z.number().int().min(16).max(2048),
    /** Cap on image tokens: lower is faster and uses less memory. */
    imageMaxTokens: z.number().int().min(64).max(4096),
    /** Longest side, in px, that photos are scaled to before analysis. */
    imageMaxSide: z.number().int().min(128).max(2048),
    timeoutMs: z.number().int().min(1000).max(300_000),
    visionIdleMs: z.number().int().min(1000).max(600_000),
    maxCaptionImages: z.number().int().min(1).max(10),
  }),
  /**
   * Prompt text. `{name}` placeholders are filled by the app (src/ai/prompts.ts lists them); a line
   * whose placeholder has no value is left out.
   */
  prompts: z.object({
    command: z.array(z.string().max(2000)).min(1).max(60),
    describe: z.string().min(1).max(2000),
    caption: z.string().min(1).max(2000),
    captionText: z.string().min(1).max(2000),
    plan: z.array(z.string().max(2000)).min(1).max(40),
  }),
});
export type AiProfile = z.infer<typeof AiProfile>;

/**
 * A file published with a release (a picture or a font), named by the SHA-256 of its bytes, so a name
 * never changes meaning and the app can cache it forever. Served at `GET /content/files/<file>`.
 */
export const CONTENT_FILE_NAME = /^[0-9a-f]{64}\.(jpg|png|ttf|otf)$/;
export const ContentFileName = z.string().regex(CONTENT_FILE_NAME);

export const Artwork = z.object({ file: ContentFileName, width: z.number().int().positive(), height: z.number().int().positive() });
export type Artwork = z.infer<typeof Artwork>;

/** The four text styles; each is a font file the app downloads and caches by its file name. */
export const TextFont = z.object({
  id: z.enum(TEXT_FONT_IDS),
  family: z.string().min(1).max(60),
  label: z.string().min(1).max(30),
  file: ContentFileName,
  /** Letter spacing as a share of the size, and line height as a multiple of it. */
  spacing: num.min(-0.2).max(0.5),
  lineHeight: num.min(0.6).max(2),
  slant: z.boolean().optional(),
});
export type TextFont = z.infer<typeof TextFont>;

/** Wording that changes with campaigns: Home's hero, the first-run intro and the reminder notifications. */
export const Wording = z.object({
  homeHero: z.object({ art: z.string(), kicker: z.string().max(40), line1: z.string().max(40), line2: z.string().max(40), accent: z.string().max(40), subtitle: z.string().max(200) }),
  onboarding: z.array(z.object({ art: z.string(), kicker: z.string().max(40), title: z.string().max(80), body: z.string().max(300) })).min(1).max(6),
  /** `{name}` and `{blurb}` are the pack's. */
  notifications: z.object({ trendTitle: z.string().max(80), trendBody: z.string().max(200), recapTitle: z.string().max(80), recapBody: z.string().max(200) }),
});
export type Wording = z.infer<typeof Wording>;

export const ContentBody = z.object({
  sizes: z.array(SizePreset).min(1).max(30),
  formats: z.array(TemplateFormatInfo).length(TEMPLATE_FORMAT_IDS.length),
  templates: z.array(Template).min(1).max(300),
  /** Which template the layout command uses for each style, in order of preference (template id without the format). */
  layoutPreference: z.record(z.enum(LAYOUT_STYLE_IDS), z.array(z.string().max(40)).min(1)),
  packs: z.array(TrendPack).max(100),
  /** Colour swatches in the text editor. */
  textColours: z.array(hex).min(1).max(24),
  /** Features switched on or off for everyone. A flag the app does not know is ignored. */
  flags: z.record(z.string().max(60), z.boolean()),
  ai: z.array(AiProfile).min(1).max(10),
  fonts: z.array(TextFont).length(TEXT_FONT_IDS.length),
  /** Pictures used on screens (sign-in, intro, Home cards, template thumbnails), by name. */
  artwork: z.record(z.string().max(40), Artwork),
  wording: Wording,
});
export type ContentBody = z.infer<typeof ContentBody>;

export const ContentRelease = ContentBody.extend({
  version: z.number().int().positive(),
  /** The oldest app version this release works with; an older app is asked to update. */
  minAppVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  publishedAt: z.iso.datetime(),
});
export type ContentRelease = z.infer<typeof ContentRelease>;

/** Compares two x.y.z versions: negative when a is older than b. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}
