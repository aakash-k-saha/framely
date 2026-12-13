import { initLlama, type LlamaContext } from 'llama.rn';
import { AiUnavailableError, type AiService, type AiStatus, type Caption, type DesignPlan, type PhotoDescription } from '../../core';
import type { AiProfile } from '@framely/shared';
import type { ModelConfig } from '../config';
import type { ModelFiles } from '../modelFiles';
import { toCaption, toCommandResult, toPhotoDescription, toPlan } from '../parse';
import { captionPrompt, captionTextPrompt, commandPrompt, commandSchema, describePrompt, planPrompt, planSchema } from '../prompts';

export interface LlamaDeps {
  /** Finds the model files on the device; null when none are installed. */
  findFiles(): Promise<ModelFiles | null>;
  /** Scales a photo so its longest side is at most maxSide and returns a local file path the model can read. */
  prepareImage(uri: string, maxSide: number): Promise<string>;
  /** The prompts and settings for this model from the current content release; null when it has none. */
  profile(): AiProfile | null;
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
 * - If the model files are missing or the model fails to load, every request fails with
 *   AiUnavailableError (AI_MODEL_MISSING or AI_MODEL_LOAD_FAILED). There are no built-in rules
 *   behind it (PRD 5.10, 8). A failed load is tried again on the next request.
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

  /** The loaded context. Throws AiUnavailableError when the model is missing or will not load. */
  async function context(): Promise<LlamaContext> {
    if (ctx) return ctx;
    if (files === undefined) files = await deps.findFiles();
    if (!files) {
      setStatus({ state: 'missing', detail: "AI isn't available: the model is missing" });
      throw new AiUnavailableError('AI_MODEL_MISSING', `${cfg.modelFile} is not in the app`);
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
      setStatus({ state: 'error', detail: "AI isn't available right now: the model couldn't start" });
      throw new AiUnavailableError('AI_MODEL_LOAD_FAILED', String(e).slice(0, 200));
    }
  }

  /** Runs fn with the vision projector loaded. Throws AiUnavailableError when it is missing or will not load. */
  async function withVision<T>(c: LlamaContext, set: AiProfile['settings'], fn: () => Promise<T>): Promise<T> {
    if (!files?.visionProjector) throw new AiUnavailableError('AI_MODEL_MISSING', `${cfg.visionProjectorFile} is not in the app`);
    if (visionTimer) clearTimeout(visionTimer);
    if (!visionOn) {
      let reason = 'initMultimodal returned false';
      try {
        visionOn = await c.initMultimodal({ path: files.visionProjector, use_gpu: true, image_max_tokens: set.imageMaxTokens });
      } catch (e) {
        visionOn = false;
        reason = String(e).slice(0, 200);
      }
      if (!visionOn) throw new AiUnavailableError('AI_MODEL_LOAD_FAILED', `Photo reading couldn't start: ${reason}`);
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
      }, set.visionIdleMs);
    }
  }

  /** This model's prompts and settings from the content release, read at each request so a new release applies at once. */
  function profile(): AiProfile {
    const p = deps.profile();
    if (!p) throw new AiUnavailableError('AI_SETTINGS_MISSING', `The content release has no AI profile for ${cfg.name}`);
    return p;
  }

  type Params = Parameters<LlamaContext['completion']>[0];
  async function complete(c: LlamaContext, timeoutMs: number, params: Params): Promise<string> {
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      void c.stopCompletion();
    }, timeoutMs);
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
        const { prompts, settings: st } = profile();
        const c = await context();
        const text = await complete(c, st.timeoutMs, {
          messages: [
            { role: 'system', content: commandPrompt(prompts, input.snapshot) },
            { role: 'user', content: input.message },
          ],
          response_format: { type: 'json_schema', json_schema: { strict: true, schema: commandSchema(input.snapshot) } },
          temperature: st.temperature,
          n_predict: st.maxReplyTokens,
        });
        return toCommandResult(text);
      }),

    describePhoto: (uri) =>
      serial(async (): Promise<PhotoDescription> => {
        const { prompts, settings: st } = profile();
        const c = await context();
        const path = await deps.prepareImage(uri, st.imageMaxSide);
        const text = await withVision(c, st, () =>
          complete(c, st.timeoutMs, {
            messages: [{ role: 'user', content: [{ type: 'text', text: describePrompt(prompts) }, { type: 'image_url', image_url: { url: path } }] }],
            response_format: { type: 'json_object' },
            temperature: st.temperature,
            n_predict: st.describeTokens,
          }),
        );
        return toPhotoDescription(text);
      }),

    writeCaption: (input) =>
      serial(async (): Promise<Caption> => {
        const { prompts, settings: st } = profile();
        const c = await context();
        const params = { response_format: { type: 'json_object' as const }, temperature: st.captionTemperature, n_predict: st.captionTokens };
        // Read the photos themselves; with no photos, write from the stored notes.
        const paths = await Promise.all(input.photoUris.slice(0, st.maxCaptionImages).map((u) => deps.prepareImage(u, st.imageMaxSide)));
        const text = paths.length
          ? await withVision(c, st, () =>
              complete(c, st.timeoutMs, {
                ...params,
                messages: [
                  { role: 'user', content: [{ type: 'text', text: captionPrompt(prompts, input.prompt) }, ...paths.map((url) => ({ type: 'image_url' as const, image_url: { url } }))] },
                ],
              }),
            )
          : await complete(c, st.timeoutMs, { ...params, messages: [{ role: 'user', content: captionTextPrompt(prompts, input.prompt, input.notes ?? []) }] });
        return toCaption(text);
      }),

    planDesign: (input) =>
      serial(async () => {
        const { prompts, settings: st } = profile();
        const c = await context();
        // Text only: the photos were described one by one beforehand, which keeps memory low.
        const text = await complete(c, st.timeoutMs, {
          messages: [{ role: 'user', content: planPrompt(prompts, input) }],
          response_format: { type: 'json_schema', json_schema: { strict: true, schema: planSchema(input.photos.length) } },
          temperature: st.planTemperature,
          n_predict: st.planTokens,
        });
        return toPlan(text) as DesignPlan;
      }),

    dispose: () =>
      serial(async () => {
        if (visionTimer) clearTimeout(visionTimer);
        await ctx?.release();
        ctx = null;
        visionOn = false;
        if (status.state !== 'idle') setStatus({ state: 'idle', detail: `${cfg.name} · loads on first use` });
      }),
  };
}
