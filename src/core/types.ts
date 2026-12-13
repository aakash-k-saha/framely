/**
 * Core project model. Everything here is plain data so it can be saved as JSON,
 * sent to the AI as a snapshot, and undone by keeping old copies.
 *
 * Coordinates are design pixels on a canvas 1080 px wide. A frame's x and y are
 * its centre, and rotation is in degrees, clockwise, about that centre.
 */

export interface Photo {
  /** The server's photo id, once uploaded. A photo without one is uploaded before its design is saved. */
  id?: string;
  /**
   * Where the phone reads the pixels: the server's preview size (empty until the design is opened and it is
   * downloaded), or the picked file until it is uploaded.
   */
  uri: string;
  /** The server's small size, for Home cards and other small thumbnails (PRD 7.3). */
  thumbUri?: string;
  width: number;
  height: number;
  /** Filled in by the AI service's photo analysis (PRD 5.6). */
  description?: string;
  tags?: string[];
}

/** Text styles. The UI maps each font id to a bundled font file. */
export type FontId = 'modern' | 'editorial' | 'hand' | 'display';
export const FONT_IDS: FontId[] = ['modern', 'editorial', 'hand', 'display'];
export type TextAlign = 'left' | 'center' | 'right';

export interface TextContent {
  content: string;
  font: FontId;
  /** Font size in canvas pixels. */
  size: number;
  color: string;
  align: TextAlign;
}

export interface Frame {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  /** null means an empty frame waiting for a photo (unless it holds text). */
  photo: Photo | null;
  /**
   * Set for a text box. Its width is the wrapping width; its height is an estimate that the
   * UI replaces with the measured height when drawing.
   */
  text?: TextContent;
}

export interface Project {
  id: string;
  name: string;
  /** Canvas size in pixels. Any size within limits; presets live in sizes.ts. */
  width: number;
  height: number;
  background: string;
  /** The Instagram post text for this design (from the assistant), shown on Export to copy. */
  post?: PostText;
  /** For a carousel: how many slides the canvas spans, side by side (2 to 10). */
  slides?: number;
  /** Drawing order: the last frame is on top. */
  frames: Frame[];
}

export interface PostText {
  caption: string;
  hashtags: string[];
}
