import { initLlama, type LlamaContext } from 'llama.rn';
import type { AiService, AiStatus, Caption, DesignPlan, PhotoDescription } from '../../core';
import type { ModelConfig } from '../config';
import type { ModelFiles } from '../modelFiles';
import { toCaption, toCommandResult, toPhotoDescription, toPlan } from '../parse';
import { captionPrompt, captionTextPrompt, commandPrompt, commandSchema, DESCRIBE_PROMPT, planPrompt, planSchema } from '../prompts';

export interface LlamaDeps {
  /** Finds the model files on the device; null when none are installed. */
  findFiles(): Promise<ModelFiles | null>;
  /** Scales a photo down to cfg.imageMaxSide and returns a local file path the model can read. */
  prepareImage(uri: string): Promise<string>;
  /** Used when the model is missing or fails to load, so chat still works. */
  fallback: AiService;
  /** For tests. */
  init?: typeof initLlama;
}

/**
 * On-device provider using llama.rn (llama.cpp with Metal). It owns loading and unloading,
 * so the rest of the app never touches the model or its memory.
 *
 * - One request at a time: the model has a single context.
 * - The vision projector loads only when a photo is read, and is freed after a short idle time.
 * - Every reply is parsed leniently (see parse.ts); a bad reply means no commands, never a crash.
 * - If the model files are missing or the model fails to load, requests go to the fallback.
 */
export function createLlamaAiService(cfg: ModelConfig, deps: LlamaDeps): AiService {
  const init = deps.init ?? initLlama;
  let ctx: LlamaContext | null = null;
  let files: ModelFiles | null | undefined; // undefined: not looked yet
  let visionOn = false;
  let visionTimer: ReturnType<typeof setTimeout> | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  let status: AiStatus = { state: 'idle', detail: `${cfg.name} · loads on first use` };
  const listeners = new Set<() => void>();
  const setStatus = (s: AiStatus) => {
    status = s;
    listeners.forEach((l) => l());
  };

  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => undefined);
    return run;
  };

  /** The loaded context, or null when the fallback should answer. */
  async function context(): Promise<LlamaContext | null> {
    if (ctx) return ctx;
    if (status.state === 'missing' || status.state === 'error') return null;
    if (files === undefined) files = await deps.findFiles();
    if (!files) {
      setStatus({ state: 'missing', detail: 'Model not installed: using simple built-in rules' });
      return null;
    }
    setStatus({ state: 'loading', detail: `Loading ${cfg.name}…` });
    try {
      ctx = await init({
        model: files.model,
        n_ctx: cfg.contextSize,
        n_gpu_layers: cfg.gpuLayers,
        use_mlock: false,
        ctx_shift: false,
        flash_attn_type: 'auto',
      });
      setStatus({ state: 'ready', detail: `${cfg.name} · on this phone` });
      return ctx;
    } catch (e) {
      setStatus({ state: 'error', detail: `Model failed to load: using simple built-in rules (${String(e).slice(0, 80)})` });
      return null;
    }
  }

  async function withVision<T>(c: LlamaContext, fn: () => Promise<T>): Promise<T | null> {
    if (!files?.visionProjector) return null;
    if (visionTimer) clearTimeout(visionTimer);
    if (!visionOn) {
      try {
        visionOn = await c.initMultimodal({ path: files.visionProjector, use_gpu: true, image_max_tokens: cfg.imageMaxTokens });
      } catch {
        visionOn = false;
      }
      if (!visionOn) return null;
    }
    try {
      return await fn();
    } finally {
      // Keep the projector for a moment (photos are often analysed in a row), then free it.
      visionTimer = setTimeout(() => {
        void serial(async () => {
          if (visionOn && ctx) await ctx.releaseMultimodal();
          visionOn = false;
        });
      }, cfg.visionIdleMs);
    }
  }

  type Params = Parameters<LlamaContext['completion']>[0];
  async function complete(c: LlamaContext, params: Params): Promise<string> {
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      void c.stopCompletion();
    }, cfg.timeoutMs);
    try {
      const res = await c.completion({ enable_thinking: false, reasoning_format: 'none', ...params });
      if (timedOut && !res.text) throw new Error('timed out');
      return res.content || res.text;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    name: cfg.name,
    status: () => status,
    onStatus(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },

    parseCommands: (input) =>
      serial(async () => {
        const c = await context();
        if (!c) return deps.fallback.parseCommands(input);
        const text = await complete(c, {
          messages: [
            { role: 'system', content: commandPrompt(input.snapshot) },
            { role: 'user', content: input.message },
          ],
          response_format: { type: 'json_schema', json_schema: { strict: true, schema: commandSchema(input.snapshot) } },
          temperature: cfg.temperature,
          n_predict: cfg.maxReplyTokens,
        });
        return toCommandResult(text);
      }),

    describePhoto: (uri) =>
      serial(async (): Promise<PhotoDescription> => {
        const c = await context();
        if (!c) return deps.fallback.describePhoto(uri);
        const path = await deps.prepareImage(uri);
        const text = await withVision(c, () =>
          complete(c, {
            messages: [{ role: 'user', content: [{ type: 'text', text: DESCRIBE_PROMPT }, { type: 'image_url', image_url: { url: path } }] }],
            response_format: { type: 'json_object' },
            temperature: cfg.temperature,
            n_predict: 128,
          }),
        );
        return text ? toPhotoDescription(text) : { description: '', tags: [] };
      }),

    writeCaption: (input) =>
      serial(async (): Promise<Caption> => {
        const c = await context();
        if (!c) return deps.fallback.writeCaption(input);
        const params = { response_format: { type: 'json_object' as const }, temperature: 0.7, n_predict: 200 };
        // Read the photos themselves when the projector is available; otherwise write from the stored notes.
        const paths = await Promise.all(input.photoUris.slice(0, cfg.maxCaptionImages).map(deps.prepareImage));
        const seen = paths.length
          ? await withVision(c, () =>
              complete(c, {
                ...params,
                messages: [
                  { role: 'user', content: [{ type: 'text', text: captionPrompt(input.prompt) }, ...paths.map((url) => ({ type: 'image_url' as const, image_url: { url } }))] },
                ],
              }),
            )
          : null;
        const text = seen ?? (await complete(c, { ...params, messages: [{ role: 'user', content: captionTextPrompt(input.prompt, input.notes ?? []) }] }));
        return toCaption(text);
      }),

    planDesign: (input) =>
      serial(async () => {
        const c = await context();
        if (!c) return deps.fallback.planDesign(input);
        // Text only: the photos were described one by one beforehand, which keeps memory low.
        const text = await complete(c, {
          messages: [{ role: 'user', content: planPrompt(input) }],
          response_format: { type: 'json_schema', json_schema: { strict: true, schema: planSchema(input.photos.length) } },
          temperature: 0.5,
          n_predict: 300,
        });
        return toPlan(text) as DesignPlan;
      }),

    dispose: () =>
      serial(async () => {
        if (visionTimer) clearTimeout(visionTimer);
        await ctx?.release();
        ctx = null;
        visionOn = false;
        // Look for the files again next time: they may have been copied in meanwhile.
        if (status.state === 'missing' || status.state === 'error') files = undefined;
        if (status.state !== 'idle') setStatus({ state: 'idle', detail: `${cfg.name} · loads on first use` });
      }),
  };
}
