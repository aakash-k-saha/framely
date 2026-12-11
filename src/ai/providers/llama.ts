import { initLlama, type LlamaContext } from 'llama.rn';
import type { AiService, Caption, PhotoDescription } from '../../core';
import type { ModelConfig } from '../config';
import { captionPrompt, commandPrompt, COMMAND_RESPONSE_SCHEMA, DESCRIBE_PROMPT } from '../prompts';

/**
 * On-device provider using llama.rn (llama.cpp). It owns loading and unloading,
 * so the rest of the app never touches the model or its memory.
 *
 * Not yet run on a device: the model files are not bundled until milestone 4.
 */
export function createLlamaAiService(cfg: ModelConfig, resolvePath: (file: string) => string): AiService {
  let ctx: LlamaContext | null = null;
  let visionOn = false;
  let queue: Promise<unknown> = Promise.resolve();

  // One request at a time: the model has a single context.
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => undefined);
    return run;
  };

  async function context(): Promise<LlamaContext> {
    if (!ctx) {
      ctx = await initLlama({
        model: resolvePath(cfg.modelFile),
        n_ctx: cfg.contextSize,
        n_gpu_layers: cfg.gpuLayers,
        use_mlock: false,
        ctx_shift: false,
      });
    }
    return ctx;
  }

  async function withVision<T>(fn: (c: LlamaContext) => Promise<T>): Promise<T> {
    const c = await context();
    if (!visionOn) {
      visionOn = await c.initMultimodal({
        path: resolvePath(cfg.visionProjectorFile),
        use_gpu: true,
        image_max_tokens: cfg.imageMaxTokens,
      });
    }
    try {
      return await fn(c);
    } finally {
      // Free the projector between uses to keep peak memory down (PRD section 7).
      await c.releaseMultimodal();
      visionOn = false;
    }
  }

  const json = <T>(text: string, fallback: T): T => {
    try {
      return JSON.parse(text) as T;
    } catch {
      return fallback;
    }
  };

  return {
    name: cfg.name,
    parseCommands: ({ snapshot, message }) =>
      serial(async () => {
        const c = await context();
        const res = await c.completion({
          messages: [
            { role: 'system', content: commandPrompt(snapshot) },
            { role: 'user', content: message },
          ],
          response_format: { type: 'json_schema', json_schema: { strict: true, schema: COMMAND_RESPONSE_SCHEMA } },
          temperature: cfg.temperature,
          n_predict: cfg.maxReplyTokens,
        });
        const out = json<{ reply?: string; commands?: unknown[] }>(res.text, {});
        return { reply: out.reply ?? '', commands: Array.isArray(out.commands) ? out.commands : [] };
      }),
    describePhoto: (uri) =>
      serial(() =>
        withVision(async (c) => {
          const res = await c.completion({
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', text: DESCRIBE_PROMPT },
                  { type: 'image_url', image_url: { url: uri } },
                ],
              },
            ],
            response_format: { type: 'json_object' },
            temperature: cfg.temperature,
            n_predict: 128,
          });
          return json<PhotoDescription>(res.text, { description: '', tags: [] });
        }),
      ),
    writeCaption: ({ photoUris, prompt }) =>
      serial(() =>
        withVision(async (c) => {
          const res = await c.completion({
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', text: captionPrompt(prompt) },
                  ...photoUris.map((url) => ({ type: 'image_url' as const, image_url: { url } })),
                ],
              },
            ],
            response_format: { type: 'json_object' },
            temperature: 0.7,
            n_predict: 200,
          });
          return json<Caption>(res.text, { caption: '', hashtags: [] });
        }),
      ),
    dispose: () =>
      serial(async () => {
        await ctx?.release();
        ctx = null;
        visionOn = false;
      }),
  };
}
