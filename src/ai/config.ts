/**
 * The one place that says which model the app runs (PRD section 7).
 * Changing the model, quantization or context size is an edit here only.
 */
export interface ModelConfig {
  /** Which provider to use. 'mock' runs without a model (web preview, tests, UI work). */
  provider: 'llama' | 'mock';
  /** Display name. */
  name: string;
  /** GGUF language model file, bundled with the app. */
  modelFile: string;
  /** Vision projector (mmproj) for photo understanding. Loaded only while reading photos. */
  visionProjectorFile: string;
  quantization: string;
  contextSize: number;
  /** Layers on the GPU (Metal). 99 means all. */
  gpuLayers: number;
  /** Cap on image tokens: lower is faster and uses less memory. */
  imageMaxTokens: number;
  /** Longest side, in px, that photos are scaled to before analysis. */
  imageMaxSide: number;
  temperature: number;
  maxReplyTokens: number;
  /** A reply that takes longer than this is stopped. */
  timeoutMs: number;
  /** The vision projector is freed after this long without a photo request. */
  visionIdleMs: number;
  /** Most photos read for one caption (each costs up to imageMaxTokens). */
  maxCaptionImages: number;
}

export const MODEL_CONFIG: ModelConfig = {
  provider: 'llama',
  name: 'Qwen3-VL 2B Instruct (Q4_K_M)',
  modelFile: 'models/Qwen3-VL-2B-Instruct-Q4_K_M.gguf',
  visionProjectorFile: 'models/mmproj-Qwen3-VL-2B-Instruct-F16.gguf',
  quantization: 'Q4_K_M',
  contextSize: 4096,
  gpuLayers: 99,
  imageMaxTokens: 384,
  imageMaxSide: 768,
  temperature: 0.2,
  maxReplyTokens: 384,
  timeoutMs: 30_000,
  visionIdleMs: 20_000,
  maxCaptionImages: 4,
};
