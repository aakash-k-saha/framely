import { AiRequestError, isAiUnavailable } from '../core';
import { ApiError, asApiError } from '../data/errors';

/** The AI error card for an AI call that failed because the model can't run or took too long (PRD 8); null for anything else. */
export function aiErrorFor(e: unknown): ApiError | null {
  if (isAiUnavailable(e)) return ApiError.local(e.code, null, { reason: e.reason });
  if (e instanceof AiRequestError && e.code === 'AI_TIMEOUT') return ApiError.local('AI_TIMEOUT', null, { reason: e.reason });
  return null;
}

/** Any failure of an AI feature as an error card: the AI's own error, or the catalogue error for it. */
export const shownError = (e: unknown): ApiError => aiErrorFor(e) ?? asApiError(e);
