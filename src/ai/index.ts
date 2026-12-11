import type { AiService } from '../core';
import { MODEL_CONFIG } from './config';
import { findModelFiles, prepareImage } from './device';
import { createLlamaAiService } from './providers/llama';
import { createMockAiService } from './providers/mock';

/** Native entry point: picks the provider named in config.ts. The mock is the fallback when no model is installed. */
export function createAiService(): AiService {
  const mock = createMockAiService();
  if (MODEL_CONFIG.provider === 'mock') return mock;
  return createLlamaAiService(MODEL_CONFIG, { findFiles: findModelFiles, prepareImage, fallback: mock });
}

export { MODEL_CONFIG };
