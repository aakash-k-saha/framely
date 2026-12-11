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

export interface AiService {
  /** Human-readable name of the provider and model, for the UI. */
  readonly name: string;
  parseCommands(input: { snapshot: CanvasSnapshot; message: string }): Promise<AiCommandResult>;
  describePhoto(uri: string): Promise<PhotoDescription>;
  writeCaption(input: { photoUris: string[]; prompt: string }): Promise<Caption>;
  /** Free model memory. */
  dispose(): Promise<void>;
}
