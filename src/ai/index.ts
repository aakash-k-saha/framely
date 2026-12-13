import type { AiService } from '../core';
import { MODEL_CONFIG } from './config';
import { findModelFiles, prepareImage } from './device';
import type { AiProfile } from '@framely/shared';
import { createLlamaAiService } from './providers/llama';

/**
 * Native entry point: the on-device model, bundled with the app, with its prompts and settings from the
 * content release. When it can't run, AI calls fail with the AI error.
 */
export function createAiService(profileFor: (model: string) => AiProfile | null): AiService {
  return createLlamaAiService(MODEL_CONFIG, { findFiles: findModelFiles, prepareImage, profile: () => profileFor(MODEL_CONFIG.name) });
}

export { MODEL_CONFIG };
