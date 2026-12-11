/**
 * Core project model. Everything here is plain data so it can be saved as JSON,
 * sent to the AI as a snapshot, and undone by keeping old copies.
 *
 * Coordinates are design pixels on a canvas 1080 px wide. A frame's x and y are
 * its centre, and rotation is in degrees, clockwise, about that centre.
 */

export interface Photo {
  uri: string;
  width: number;
  height: number;
  /** Filled in by the AI service's photo analysis (PRD 5.6). */
  description?: string;
  tags?: string[];
  /** Set for the app's built-in sample photos, so a saved design can find them again after an update. */
  sample?: string;
}

export interface Frame {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  /** null means an empty frame waiting for a photo. */
  photo: Photo | null;
}

export interface Project {
  id: string;
  name: string;
  /** Canvas size in pixels. Any size within limits; presets live in sizes.ts. */
  width: number;
  height: number;
  background: string;
  /** True for the sample designs shipped with the app. */
  sample?: boolean;
  /** Drawing order: the last frame is on top. */
  frames: Frame[];
}
