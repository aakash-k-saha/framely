import type { AiService } from '../core';
import { MODEL_CONFIG } from './config';
import { findModelFiles, prepareImage } from './device';
import { createLlamaAiService } from './providers/llama';

/** Native entry point: the on-device model, bundled with the app. When it can't run, AI calls fail with the AI error. */
export function createAiService(): AiService {
  return createLlamaAiService(MODEL_CONFIG, { findFiles: findModelFiles, prepareImage });
}

export { MODEL_CONFIG };
