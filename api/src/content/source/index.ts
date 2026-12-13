import type { ContentBody } from '@framely/shared';
import { QWEN3_VL_2B } from './ai';
import { FORMATS } from './geometry';
import { TREND_PACKS } from './packs';
import { TEMPLATES } from './templates';

/**
 * The content the next release publishes (PRD 7.4). Edit here, then run `npm -w @framely/api run
 * content:publish` (or the same script in the API container): it checks the release and publishes it
 * as a new version only if something changed.
 */
export const MIN_APP_VERSION = '1.0.0';

export function contentBody(): ContentBody {
  return {
    sizes: [
      { id: 'portrait', name: 'Portrait post', ratio: '4:5', width: 1080, height: 1350 },
      { id: 'square', name: 'Square post', ratio: '1:1', width: 1080, height: 1080 },
      { id: 'story', name: 'Story & Reel', ratio: '9:16', width: 1080, height: 1920 },
      { id: 'classic', name: 'Classic', ratio: '3:4', width: 1080, height: 1440 },
      { id: 'landscape', name: 'Landscape', ratio: '1.91:1', width: 1080, height: 566 },
      { id: 'wide', name: 'Widescreen', ratio: '16:9', width: 1920, height: 1080 },
    ],
    formats: FORMATS,
    templates: TEMPLATES,
    layoutPreference: {
      grid: ['single', 'duo-v', 'strips', 'grid4', 'mosaic5', 'grid6', 'trio-l'],
      hero: ['single', 'duo-v', 'trio-l', 'trio-t', 'hero3', 'mosaic5', 'grid6'],
      columns: ['single', 'duo-v', 'strips', 'grid4', 'mosaic5', 'grid6'],
      rows: ['single', 'duo-h', 'strips', 'trio-t', 'hero3', 'grid4', 'mosaic5', 'grid6'],
      collage: ['single', 'duo-v', 'scatter', 'grid4', 'mosaic5', 'grid6'],
    },
    packs: TREND_PACKS,
    textColours: ['#FFFFFF', '#111113', '#FF6A1F', '#F4F1EC', '#E8D9C4', '#1F3A2E', '#C2412D', '#3B5BDB'],
    flags: {},
    ai: [QWEN3_VL_2B],
  };
}
