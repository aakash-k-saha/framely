import { Paths } from 'expo-file-system';
import type { AiService } from '../core';
import { MODEL_CONFIG } from './config';
import { createLlamaAiService } from './providers/llama';
import { createMockAiService } from './providers/mock';

/** Native entry point: picks the provider named in config.ts. */
export function createAiService(): AiService {
  if (MODEL_CONFIG.provider === 'mock') return createMockAiService();
  return createLlamaAiService(MODEL_CONFIG, (file) => `${Paths.bundle.uri}${file}`);
}

export { MODEL_CONFIG };
