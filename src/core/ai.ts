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
  /** Free model memory. */
  dispose(): Promise<void>;
}
