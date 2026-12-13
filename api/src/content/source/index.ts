import type { ContentBody } from '@framely/shared';
import { QWEN3_VL_2B } from './ai';
import { ARTWORK } from './artwork';
import { FORMATS } from './geometry';
import { TREND_PACKS } from './packs';
import { TEMPLATES } from './templates';

/**
 * The content the next release publishes (PRD 7.4). Edit here, then run `npm -w @framely/api run
 * content:publish` (or `node dist/publish.js` in the API container): it uploads the pictures and fonts,
 * checks the release and publishes it as a new version only if something changed. Files are named by
 * their path under api/content/assets here; publishing renames them to the hash of their bytes.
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
    fonts: [
      { id: 'modern', family: 'Manrope', label: 'Modern', file: 'fonts/Manrope_800ExtraBold.ttf', spacing: -0.035, lineHeight: 1.08 },
      { id: 'editorial', family: 'Playfair Display', label: 'Editorial', file: 'fonts/PlayfairDisplay_700Bold_Italic.ttf', spacing: -0.01, lineHeight: 1.1, slant: true },
      { id: 'hand', family: 'Caveat', label: 'Handwritten', file: 'fonts/Caveat_700Bold.ttf', spacing: 0, lineHeight: 1.0 },
      { id: 'display', family: 'Bebas Neue', label: 'Display', file: 'fonts/BebasNeue_400Regular.ttf', spacing: 0.02, lineHeight: 0.98 },
    ],
    artwork: ARTWORK,
    wording: {
      homeHero: {
        art: 'leafeye', kicker: 'YOUR PHOTO STUDIO', line1: 'Turn moments', line2: 'into', accent: 'frames.',
        subtitle: 'Collages for posts and stories, laid out by hand or by asking. Your designs follow you to every phone.',
      },
      onboarding: [
        { art: 'greenhouse', kicker: 'FRAMELY', title: 'Turn moments into frames.', body: 'Posts, squares and stories at any size. Start from a template or a blank canvas, then add text in four type styles.' },
        { art: 'blossom', kicker: 'THE ASSISTANT', title: 'Just say what you want.', body: '“Make it a 3-photo grid.” “Move the dog photo left.” “Write a caption.” Every change can be undone.' },
        { art: 'reddress', kicker: 'PRIVATE BY DESIGN', title: 'Private by design.', body: 'Only you can see what you make. The assistant runs right on this iPhone, so your photos are never sent to an AI service.' },
      ],
      notifications: {
        trendTitle: 'New on Framely: {name}', trendBody: '{blurb} Fresh templates are in Trending.',
        recapTitle: 'Your month in photos is ready', recapBody: "Framely made last month's recap. Open it to post or tweak it.",
      },
    },
  };
}
