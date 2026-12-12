import type { AiService } from '../core';
import { MODEL_CONFIG } from './config';
import { createMockAiService } from './providers/mock';

/** Web preview: there is no on-device model in a browser, so it always uses the mock. */
export function createAiService(): AiService {
  return createMockAiService(650);
}

export { MODEL_CONFIG };
