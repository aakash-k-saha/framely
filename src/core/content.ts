import type { LayoutStyle } from './layout';
import type { SizePreset } from './sizes';
import type { Template, TemplateFormat } from './templates';
import type { TrendPack } from './trends';

/**
 * The parts of the current content release (PRD 7.4) that core needs: templates, the layout command's
 * preferences, trend packs and size presets. The data layer loads the release from the API and sets it
 * here; nothing is built in. Using core before content is set is a programming error and throws.
 */
export interface CoreContent {
  version: number;
  sizes: SizePreset[];
  formats: { id: TemplateFormat; label: string; width: number; height: number }[];
  templates: Template[];
  layoutPreference: Record<LayoutStyle, string[]>;
  packs: TrendPack[];
}

let current: CoreContent | null = null;

export function setCoreContent(c: CoreContent | null): void {
  current = c;
}

export function coreContent(): CoreContent {
  if (!current) throw new Error('Content is not loaded yet');
  return current;
}

export const sizePresets = () => coreContent().sizes;
export const templateFormats = () => coreContent().formats;
export const templatesFor = (format: TemplateFormat) => coreContent().templates.filter((t) => t.format === format);
