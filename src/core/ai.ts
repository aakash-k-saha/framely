import type { CanvasSnapshot } from './snapshot';

/**
 * The port between core and the AI. Core only knows this interface; the
 * implementations (llama.rn, mock, anything later) live in src/ai and can change
 * without touching core.
 */
export interface AiCommandResult {
  /** Untrusted: core validates these before applying. */
  commands: unknown[];
  /** Short message to show in the chat. */
  reply: string;
}

export interface PhotoDescription {
  description: string;
  tags: string[];
}

export interface Caption {
  caption: string;
  hashtags: string[];
}

/**
 * Thrown by every AI call when the model cannot run (PRD 8): the app shows this error and never
 * answers with built-in rules instead. The UI turns the code into its error card.
 */
export class AiUnavailableError extends Error {
  constructor(
    readonly code: 'AI_MODEL_MISSING' | 'AI_MODEL_LOAD_FAILED' | 'AI_SETTINGS_MISSING',
    /** The technical reason, for Details. */
    readonly reason: string,
  ) {
    super(`${code}: ${reason}`);
    this.name = 'AiUnavailableError';
  }
}

export const isAiUnavailable = (e: unknown): e is AiUnavailableError => e instanceof AiUnavailableError;

/**
 * One AI request that ran but did not finish: it took longer than the release allows (AI_TIMEOUT), or
 * it was stopped because the person touched the screen while a photo was read in the background
 * (AI_INTERRUPTED, never shown: the photo is read again later).
 */
export class AiRequestError extends Error {
  constructor(
    readonly code: 'AI_TIMEOUT' | 'AI_INTERRUPTED',
    readonly reason: string,
  ) {
    super(`${code}: ${reason}`);
    this.name = 'AiRequestError';
  }
}

export const isAiInterrupted = (e: unknown): boolean => e instanceof AiRequestError && e.code === 'AI_INTERRUPTED';

/** The kinds of AI request, as the server records them (shared AI_TASKS). */
export type AiTask = 'parse_commands' | 'describe_photo' | 'write_caption' | 'plan_design';

/** One AI request that ran on the phone, without its prompt or reply (PRD 7.6). */
export interface AiRunReport {
  task: AiTask;
  ms: number;
  promptTokens: number | null;
  replyTokens: number | null;
  outcome: 'ok' | 'error';
  errorCode: string | null;
  ranAt: string;
}

/** Where the AI stands, for the chat header. */
export type AiState = 'idle' | 'loading' | 'ready' | 'missing' | 'error';
export interface AiStatus {
  state: AiState;
  /** One short line for people, e.g. "AI isn't available on this phone right now". */
  detail: string;
}

/** What "Make it for me" tells the AI about the photos (numbered from 1). */
export interface DesignPlanInput {
  photos: { n: number; description?: string; tags?: string[]; shape: 'portrait' | 'landscape' | 'square' }[];
  /** slides: set for a seamless carousel. */
  canvas: { width: number; height: number; slides?: number };
  /** Optional wish, e.g. "moody" or "for my mum's birthday". */
  prompt?: string;
}

/** The AI's choices for a whole design. Untrusted: core checks and repairs it. */
export interface DesignPlan {
  /** Photo numbers in the order they fill the layout; the first gets the largest slot. */
  order: number[];
  style: 'grid' | 'hero' | 'columns' | 'rows' | 'collage';
  caption: string;
  hashtags: string[];
  /** Optional canvas colour, #rrggbb. */
  background?: string;
}

export interface AiService {
  /** Human-readable name of the provider and model, for the UI. */
  readonly name: string;
  /** Current state. */
  status(): AiStatus;
  /** Called whenever status() changes. Returns an unsubscribe function. */
  onStatus(listener: () => void): () => void;
  parseCommands(input: { snapshot: CanvasSnapshot; message: string }): Promise<AiCommandResult>;
  /** signal: stops a background read when the person touches the screen (AiRequestError AI_INTERRUPTED). */
  describePhoto(uri: string, opts?: { signal?: AbortSignal }): Promise<PhotoDescription>;
  /** notes are the stored photo descriptions, used when there are no photos to read. */
  writeCaption(input: { photoUris: string[]; prompt: string; notes?: string[] }): Promise<Caption>;
  /** "Make it for me": choose layout, order, caption and hashtags for a set of photos. */
  planDesign(input: DesignPlanInput): Promise<DesignPlan>;
  /** Free model memory. */
  dispose(): Promise<void>;
}
