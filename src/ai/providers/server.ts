import type { AiService, AiStatus, DesignPlan } from '../../core';
import type { AiProfile } from '@framely/shared';
import type { ModelConfig } from '../config';
import { toCaption, toCommandResult, toPhotoDescription, toPlan } from '../parse';
import { captionPrompt, captionTextPrompt, commandPrompt, commandSchema, describePrompt, planPrompt, planSchema } from '../prompts';

/**
 * Talks to llama.cpp's llama-server (OpenAI-style /v1/chat/completions) with exactly the
 * prompts, schema and parsing the phone uses. It exists to evaluate and tune the model on a
 * Mac with the same GGUF files (scripts/eval.ts); the app itself never uses the network.
 */
export function createServerAiService(cfg: ModelConfig, profile: AiProfile, opts: { url: string; readImage: (uri: string) => Promise<string> }): AiService {
  const { prompts: pr, settings: st } = profile;
  const status: AiStatus = { state: 'ready', detail: `${cfg.name} via ${opts.url}` };
  async function chat(messages: unknown[], extra: Record<string, unknown>): Promise<string> {
    const res = await fetch(`${opts.url.replace(/\/$/, '')}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, chat_template_kwargs: { enable_thinking: false }, ...extra }),
    });
    if (!res.ok) throw new Error(`llama-server answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return body.choices?.[0]?.message?.content ?? '';
  }
  const image = async (uri: string) => ({ type: 'image_url', image_url: { url: await opts.readImage(uri) } });
  return {
    name: `${cfg.name} (llama-server)`,
    status: () => status,
    onStatus: () => () => {},
    async parseCommands({ snapshot, message }) {
      const text = await chat(
        [{ role: 'system', content: commandPrompt(pr, snapshot) }, { role: 'user', content: message }],
        { response_format: { type: 'json_schema', json_schema: { strict: true, schema: commandSchema(snapshot) } }, temperature: st.temperature, max_tokens: st.maxReplyTokens },
      );
      return toCommandResult(text);
    },
    async describePhoto(uri) {
      const text = await chat([{ role: 'user', content: [{ type: 'text', text: describePrompt(pr) }, await image(uri)] }], { response_format: { type: 'json_object' }, temperature: st.temperature, max_tokens: st.describeTokens });
      return toPhotoDescription(text);
    },
    async writeCaption({ photoUris, prompt, notes = [] }) {
      const imgs = await Promise.all(photoUris.slice(0, st.maxCaptionImages).map(image));
      const content = imgs.length ? [{ type: 'text', text: captionPrompt(pr, prompt) }, ...imgs] : captionTextPrompt(pr, prompt, notes);
      return toCaption(await chat([{ role: 'user', content }], { response_format: { type: 'json_object' }, temperature: st.captionTemperature, max_tokens: st.captionTokens }));
    },
    async planDesign(input) {
      const text = await chat([{ role: 'user', content: planPrompt(pr, input) }], {
        response_format: { type: 'json_schema', json_schema: { strict: true, schema: planSchema(input.photos.length) } }, temperature: st.planTemperature, max_tokens: st.planTokens,
      });
      return toPlan(text) as DesignPlan;
    },
    async dispose() {},
  };
}
