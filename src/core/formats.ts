import type { Format, FormatId } from './types';

export const FORMATS: Record<FormatId, Format> = {
  post: { id: 'post', label: 'Post 4:5', width: 1080, height: 1350 },
  square: { id: 'square', label: 'Square 1:1', width: 1080, height: 1080 },
  story: { id: 'story', label: 'Story 9:16', width: 1080, height: 1920 },
};

export const FORMAT_IDS = Object.keys(FORMATS) as FormatId[];
