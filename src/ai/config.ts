/**
 * Which model the app ships with (PRD section 7): the files, quantization and context size, which
 * need a new build. The prompts and settings such as temperature, token limits and image size come
 * from the content release, in the AI profile whose `model` matches `name` (shared/src/content.ts).
 */
export interface ModelConfig {
  /** Display name, and the key of this model's AI profile in the content release. */
  name: string;
  /** GGUF language model file, bundled with the app. */
  modelFile: string;
  /** Vision projector (mmproj) for photo understanding. Loaded only while reading photos. */
  visionProjectorFile: string;
  quantization: string;
  contextSize: number;
  /** Layers on the GPU (Metal). 99 means all. */
  gpuLayers: number;
  /** The model is unloaded after this long without a request, to give its memory back (PRD 5.7). */
  unloadAfterMs: number;
}

export const MODEL_CONFIG: ModelConfig = {
  name: 'Qwen3-VL 2B Instruct (Q4_K_M)',
  modelFile: 'models/Qwen3VL-2B-Instruct-Q4_K_M.gguf',
  visionProjectorFile: 'models/mmproj-Qwen3VL-2B-Instruct-F16.gguf',
  quantization: 'Q4_K_M',
  contextSize: 4096,
  gpuLayers: 99,
  unloadAfterMs: 60_000,
};
