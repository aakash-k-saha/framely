import { isAiUnavailable } from '../core';
import { ApiError } from '../data/errors';

/** The AI error card for an AI call that failed because the model can't run (PRD 8); null for anything else. */
export function aiErrorFor(e: unknown): ApiError | null {
  return isAiUnavailable(e) ? ApiError.local(e.code, null, { reason: e.reason }) : null;
}
