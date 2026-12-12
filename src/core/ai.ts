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

/** Where the AI stands, for the chat header. */
export type AiState = 'preview' | 'idle' | 'loading' | 'ready' | 'missing' | 'error';
export interface AiStatus {
  state: AiState;
  /** One short line for people, e.g. "Model not installed: using simple rules". */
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
  /** Current state. Providers without a model report 'preview'. */
  status(): AiStatus;
  /** Called whenever status() changes. Returns an unsubscribe function. */
  onStatus(listener: () => void): () => void;
  parseCommands(input: { snapshot: CanvasSnapshot; message: string }): Promise<AiCommandResult>;
  describePhoto(uri: string): Promise<PhotoDescription>;
  /** notes are the stored photo descriptions, used when the model cannot read images. */
  writeCaption(input: { photoUris: string[]; prompt: string; notes?: string[] }): Promise<Caption>;
  /** "Make it for me": choose layout, order, caption and hashtags for a set of photos. */
  planDesign(input: DesignPlanInput): Promise<DesignPlan>;
  /** Free model memory. */
  dispose(): Promise<void>;
}
