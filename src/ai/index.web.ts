import type { AiProfile } from '@framely/shared';
import { AiUnavailableError, type AiRunReport, type AiService } from '../core';
import { MODEL_CONFIG } from './config';

/**
 * Web preview (development only, D-8): a browser has no on-device model, so every AI call fails with
 * AI_MODEL_MISSING, the same error a phone without the model shows. There are no built-in rules.
 */
export function createAiService(_profileFor: (model: string) => AiProfile | null, _onRun: (model: string, run: AiRunReport) => void): AiService {
  const fail = async (): Promise<never> => {
    throw new AiUnavailableError('AI_MODEL_MISSING', 'The web preview has no on-device model');
  };
  const status = { state: 'missing', detail: "AI isn't available in the web preview" } as const;
  return {
    name: `${MODEL_CONFIG.name} (not in the web preview)`,
    status: () => status,
    onStatus: () => () => {},
    parseCommands: fail,
    describePhoto: fail,
    writeCaption: fail,
    planDesign: fail,
    dispose: async () => {},
  };
}

export { MODEL_CONFIG };
