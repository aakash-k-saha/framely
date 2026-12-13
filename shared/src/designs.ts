import { z } from 'zod';

/** Canvas limits, the same as the editor's (src/core/sizes.ts); a carousel is up to 10 slides wide. */
export const CANVAS_MIN = 320;
export const CANVAS_MAX = 4096;
export const SLIDES_MAX = 10;
export const FRAMES_MAX = 200;

const num = z.number().finite();

/** A photo placed in a frame: the server's photo id, never a file path (PRD 7.2). */
export const FramePhoto = z.object({
  photoId: z.uuid(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** The AI's description and tags, kept with the design until photo records hold them (milestone 6). */
  description: z.string().max(2000).optional(),
  tags: z.array(z.string().max(60)).max(30).optional(),
});
export type FramePhoto = z.infer<typeof FramePhoto>;

export const FrameText = z.object({
  content: z.string().max(2000),
  font: z.enum(['modern', 'editorial', 'hand', 'display']),
  size: num.positive().max(2000),
  color: z.string().max(40),
  align: z.enum(['left', 'center', 'right']),
});

export const Frame = z.object({
  id: z.string().min(1).max(64),
  x: num,
  y: num,
  width: num.positive(),
  height: num.positive(),
  rotation: num,
  photo: FramePhoto.nullable(),
  text: FrameText.optional(),
});
export type Frame = z.infer<typeof Frame>;

export const PostText = z.object({ caption: z.string().max(2200), hashtags: z.array(z.string().max(100)).max(30) });

/** What the app sends when it creates or saves a design. */
export const DesignInput = z
  .object({
    name: z.string().trim().min(1).max(120),
    width: z.number().int().min(CANVAS_MIN),
    height: z.number().int().min(CANVAS_MIN).max(CANVAS_MAX),
    background: z.string().min(1).max(40),
    slides: z.number().int().min(2).max(SLIDES_MAX).nullable(),
    post: PostText.nullable(),
    frames: z.array(Frame).max(FRAMES_MAX),
  })
  .refine((d) => d.width <= CANVAS_MAX * (d.slides ?? 1), { path: ['width'], message: `At most ${CANVAS_MAX} px per slide` });
export type DesignInput = z.infer<typeof DesignInput>;

export const Design = z.object({
  id: z.uuid(),
  name: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  background: z.string(),
  slides: z.number().int().nullable(),
  post: PostText.nullable(),
  frames: z.array(Frame),
  /** Goes up by one with every save. A save names the version it started from. */
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  /** Set while the design is in Recently deleted (30 days). */
  deletedAt: z.iso.datetime().nullable(),
});
export type Design = z.infer<typeof Design>;

export const DesignsResponse = z.object({ designs: z.array(Design) });
/** `baseVersion` is the version the edit started from; 0 creates the design with the id in the path (made by the app). */
export const SaveDesignRequest = z.object({ baseVersion: z.number().int().min(0), design: DesignInput });
export const DesignIdParams = z.object({ id: z.uuid() });
/** Days a deleted design stays restorable before its row and unused photos are removed. */
export const DESIGN_RESTORE_DAYS = 30;
