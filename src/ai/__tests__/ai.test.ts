import { describe, expect, it, vi } from 'vitest';

vi.mock('llama.rn', () => ({ initLlama: vi.fn() }));

import { AiUnavailableError, createEditor, isCaptionRequest, makeItForMe, newProject, startPhotoAnalysis, toSnapshot, validateCommands, type AiService } from '../../core';
import { QWEN3_VL_2B } from '../../../api/src/content/source/ai';
import { MODEL_CONFIG } from '../config';
import { pickModelFiles } from '../modelFiles';
import { extractJson, toCaption, toCommandResult, toPhotoDescription } from '../parse';
import { commandSchema } from '../prompts';
import { createLlamaAiService } from '../providers/llama';
import { createMockAiService } from '../providers/mock';

const cfg = MODEL_CONFIG;
// The AI profile the content release publishes, with short timers so the tests run fast.
const PROFILE = { ...QWEN3_VL_2B, settings: { ...QWEN3_VL_2B.settings, timeoutMs: 200, visionIdleMs: 10 } };
const FILES = { model: '/m/model.gguf', visionProjector: '/m/mmproj.gguf' };

/** A stand-in for a llama.rn context that answers with canned text. */
function fakeContext(answers: string[] | ((p: any) => string), opts: { visionOk?: boolean } = {}) {
  const calls: any[] = [];
  const ctx = {
    calls,
    completion: vi.fn(async (p: any) => {
      calls.push(p);
      const text = typeof answers === 'function' ? answers(p) : answers.shift() ?? '';
      return { text, content: text.replace(/<think>[\s\S]*?<\/think>/, '') };
    }),
    initMultimodal: vi.fn(async () => opts.visionOk ?? true),
    releaseMultimodal: vi.fn(async () => {}),
    stopCompletion: vi.fn(async () => {}),
    release: vi.fn(async () => {}),
  };
  return ctx;
}

function service(ctx: ReturnType<typeof fakeContext> | Error, files: typeof FILES | null = FILES, profile: typeof PROFILE | null = PROFILE) {
  const init = vi.fn(async () => {
    if (ctx instanceof Error) throw ctx;
    return ctx as any;
  });
  const ai = createLlamaAiService(cfg, { findFiles: async () => files, prepareImage: async (u) => `/small/${u}`, profile: () => profile, init });
  return { ai, init };
}

const twoPhotos = () => {
  const ed = createEditor(newProject());
  ed.run([
    { type: 'add_frame', id: 'a', x: 300, y: 400, width: 400, height: 500, photo: { uri: 'beach.jpg', width: 800, height: 1000 } },
    { type: 'add_frame', id: 'b', x: 700, y: 900, width: 400, height: 500, photo: { uri: 'city.jpg', width: 800, height: 1000 } },
  ]);
  return ed;
};

describe('lenient parsing of model replies', () => {
  it('reads JSON wrapped in think blocks, code fences and chatter', () => {
    expect(extractJson('<think>hmm</think>```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Sure! Here you go: {"reply":"ok","commands":[]} hope that helps')).toEqual({ reply: 'ok', commands: [] });
    expect(extractJson('text {"s":"a } inside"} more')).toEqual({ s: 'a } inside' });
    expect(extractJson('no json here')).toBeNull();
  });

  it('turns junk into no commands with a helpful reply, never a throw', () => {
    const r = toCommandResult('I cannot help');
    expect(r.commands).toEqual([]);
    expect(r.reply).toMatch(/move photo 1/);
    expect(toCommandResult('{"commands":[{"type":"delete","id":"a"}, 3, null]}')).toEqual({ reply: 'Done.', commands: [{ type: 'delete', id: 'a' }] });
  });

  it('cleans descriptions and captions', () => {
    expect(toPhotoDescription('{"description":" A beach ","tags":["Sea","",4,"Sand"]}')).toEqual({ description: 'A beach', tags: ['sea', 'sand'] });
    expect(toCaption('{"caption":"Sun days","hashtags":["beach","#summer vibes","#"]}')).toEqual({ caption: 'Sun days', hashtags: ['#beach', '#summervibes'] });
  });
});

describe('command schema for constrained decoding', () => {
  it('only allows frame ids that exist, and leaves out set_photo', () => {
    const ed = twoPhotos();
    ed.run([{ type: 'add_text', id: 't1', content: 'Hi' }]);
    const schema = commandSchema(toSnapshot(ed.project));
    const variants = schema.properties.commands.items.anyOf as any[];
    const types = variants.map((v) => v.properties.type.const);
    expect(types).not.toContain('set_photo');
    expect(variants.find((v) => v.properties.type.const === 'move').properties.id.enum).toEqual(['a', 'b', 't1']);
    expect(variants.find((v) => v.properties.type.const === 'set_text').properties.id.enum).toEqual(['t1']);
  });

  it('drops frame commands on an empty canvas', () => {
    const types = (commandSchema(toSnapshot(newProject())).properties.commands.items.anyOf as any[]).map((v) => v.properties.type.const);
    expect(types).toEqual(['add_frame', 'set_background', 'set_size', 'add_text', 'apply_layout']);
  });
});

describe('finding model files', () => {
  const names = { modelFile: 'models/Qwen3-VL-2B-Instruct-Q4_K_M.gguf', visionProjectorFile: 'models/mmproj-Qwen3-VL-2B-Instruct-F16.gguf' };
  it('prefers the configured names', () => {
    const r = pickModelFiles([{ dir: '/app/models/', files: ['a.gguf', 'Qwen3-VL-2B-Instruct-Q4_K_M.gguf', 'mmproj-a.gguf', 'mmproj-Qwen3-VL-2B-Instruct-F16.gguf'] }], names);
    expect(r).toEqual({ model: '/app/models/Qwen3-VL-2B-Instruct-Q4_K_M.gguf', visionProjector: '/app/models/mmproj-Qwen3-VL-2B-Instruct-F16.gguf' });
  });
  it('accepts other file names, and works without a projector', () => {
    expect(pickModelFiles([{ dir: '/d', files: ['notes.txt', 'mmproj-x.gguf', 'Qwen3VL-2B-Q4.gguf'] }], names)).toEqual({ model: '/d/Qwen3VL-2B-Q4.gguf', visionProjector: '/d/mmproj-x.gguf' });
    expect(pickModelFiles([{ dir: '/d', files: ['model.gguf'] }], names)).toEqual({ model: '/d/model.gguf', visionProjector: null });
    expect(pickModelFiles([{ dir: '/d', files: ['mmproj-x.gguf'] }], names)).toBeNull();
  });
});

describe('on-device provider (llama.rn stubbed)', () => {
  it('sends the canvas and a per-canvas schema, and parses a fenced reply', async () => {
    const ctx = fakeContext(['<think>x</think>```json\n{"reply":"Moved it.","commands":[{"type":"move_by","id":"a","dx":-100,"dy":0}]}\n```']);
    const { ai } = service(ctx);
    const ed = twoPhotos();
    expect(ai.status().state).toBe('idle');
    const reply = await ed.chat(ai, 'move the beach photo left');
    expect(reply).toBe('Moved it.');
    expect(ed.project.frames[0].x).toBe(200);
    expect(ai.status().state).toBe('ready');
    const p = ctx.calls[0];
    expect(p.enable_thinking).toBe(false);
    expect(p.messages[0].content).toContain('"id":"a"');
    expect(p.response_format.json_schema.schema.properties.commands.items.anyOf.length).toBeGreaterThan(5);
  });

  it('shows the AI error when no model is installed, and never answers with built-in rules', async () => {
    const { ai, init } = service(fakeContext([]), null);
    const ed = twoPhotos();
    const err = await ed.chat(ai, 'swap frame 1 and 2').catch((e) => e);
    expect(err).toBeInstanceOf(AiUnavailableError);
    expect(err.code).toBe('AI_MODEL_MISSING');
    expect(init).not.toHaveBeenCalled();
    expect(ai.status().state).toBe('missing');
    expect(ed.getState().history.past.length).toBe(1);
  });

  it('shows the AI error when the model fails to load, and tries again on the next request', async () => {
    const { ai, init } = service(new Error('out of memory'));
    const ask = () => ai.parseCommands({ snapshot: toSnapshot(newProject()), message: 'hi' });
    await expect(ask()).rejects.toMatchObject({ code: 'AI_MODEL_LOAD_FAILED', reason: expect.stringContaining('out of memory') });
    expect(ai.status().state).toBe('error');
    await expect(ask()).rejects.toMatchObject({ code: 'AI_MODEL_LOAD_FAILED' });
    expect(init).toHaveBeenCalledTimes(2);
    await ai.dispose();
    expect(ai.status().state).toBe('idle');
  });

  it('shows the AI error when the content release has no AI profile for this model, without loading it', async () => {
    const { ai, init } = service(fakeContext([]), FILES, null);
    await expect(ai.parseCommands({ snapshot: toSnapshot(newProject()), message: 'hi' })).rejects.toMatchObject({ code: 'AI_SETTINGS_MISSING' });
    expect(init).not.toHaveBeenCalled();
  });

  it('uses the prompts and settings from the content release', async () => {
    const ctx = fakeContext(['{"reply":"ok","commands":[]}']);
    const custom = { ...PROFILE, settings: { ...PROFILE.settings, temperature: 0.9, maxReplyTokens: 99 }, prompts: { ...PROFILE.prompts, command: ['Be brief. Canvas: {canvas}'] } };
    const { ai } = service(ctx, FILES, custom);
    await ai.parseCommands({ snapshot: toSnapshot(newProject()), message: 'hi' });
    expect(ctx.calls[0]).toMatchObject({ temperature: 0.9, n_predict: 99 });
    expect(ctx.calls[0].messages[0].content).toMatch(/^Be brief\. Canvas: \{"canvas"/);
  });

  it('Make it for me shows the AI error instead of a layout from built-in rules', async () => {
    const { ai } = service(fakeContext([]), null);
    const ed = twoPhotos();
    const before = ed.project;
    await expect(makeItForMe(ed, ai)).rejects.toMatchObject({ code: 'AI_MODEL_MISSING' });
    expect(ed.project).toBe(before);
  });

  it('stops background photo reading when the model is missing', async () => {
    const { ai } = service(fakeContext([]), null);
    const errors: unknown[] = [];
    const stop = startPhotoAnalysis(twoPhotos(), ai, (e) => errors.push(e));
    await new Promise((r) => setTimeout(r, 10));
    expect(errors).toHaveLength(1);
    stop();
  });

  it('runs one request at a time', async () => {
    let active = 0;
    let most = 0;
    const ctx = fakeContext(() => '{"reply":"ok","commands":[]}');
    ctx.completion.mockImplementation(async () => {
      most = Math.max(most, ++active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return { text: '{"reply":"ok","commands":[]}', content: '{"reply":"ok","commands":[]}' };
    });
    const { ai } = service(ctx);
    const snap = toSnapshot(newProject());
    await Promise.all([1, 2, 3].map(() => ai.parseCommands({ snapshot: snap, message: 'x' })));
    expect(most).toBe(1);
  });

  it('stops a reply that runs too long', async () => {
    const ctx = fakeContext([]);
    ctx.completion.mockImplementation(() => new Promise((r) => ctx.stopCompletion.mockImplementation(async () => r({ text: '', content: '' }))));
    const { ai } = service(ctx);
    await expect(ai.parseCommands({ snapshot: toSnapshot(newProject()), message: 'x' })).rejects.toThrow(/timed out/);
    expect(ctx.stopCompletion).toHaveBeenCalled();
  });

  it('reads photos with the vision projector, scaled down, and frees it when idle', async () => {
    const ctx = fakeContext(['{"description":"Waves on a sandy beach","tags":["beach","sea"]}']);
    const { ai } = service(ctx);
    const d = await ai.describePhoto('beach.jpg');
    expect(d).toEqual({ description: 'Waves on a sandy beach', tags: ['beach', 'sea'] });
    expect(ctx.initMultimodal).toHaveBeenCalledWith(expect.objectContaining({ path: '/m/mmproj.gguf', image_max_tokens: PROFILE.settings.imageMaxTokens }));
    expect(ctx.calls[0].messages[0].content[1].image_url.url).toBe('/small/beach.jpg');
    await new Promise((r) => setTimeout(r, 40));
    expect(ctx.releaseMultimodal).toHaveBeenCalled();
  });

  it('shows the AI error when the projector will not load, instead of writing from notes', async () => {
    const ctx = fakeContext(['{"caption":"Salt air.","hashtags":["beach"]}'], { visionOk: false });
    const { ai } = service(ctx);
    await expect(ai.writeCaption({ photoUris: ['a.jpg'], prompt: 'fun', notes: ['A beach at sunset'] })).rejects.toMatchObject({ code: 'AI_MODEL_LOAD_FAILED' });
    expect(ctx.calls).toHaveLength(0);
  });

  it('writes a caption from stored notes when there are no photos to read', async () => {
    const ctx = fakeContext(['{"caption":"Salt air.","hashtags":["beach"]}']);
    const { ai } = service(ctx);
    const c = await ai.writeCaption({ photoUris: [], prompt: 'fun', notes: ['A beach at sunset'] });
    expect(c).toEqual({ caption: 'Salt air.', hashtags: ['#beach'] });
    expect(ctx.calls[0].messages[0].content).toContain('A beach at sunset');
  });
});

describe('photo analysis and captions in the editor', () => {
  it('describes each new photo once, without adding an undo step', async () => {
    const describe = vi.fn(async (uri: string) => ({ description: `About ${uri}`, tags: ['t'] }));
    const ai = { ...createMockAiService(), describePhoto: describe } as AiService;
    const ed = createEditor(newProject());
    const stop = startPhotoAnalysis(ed, ai);
    ed.run([{ type: 'add_frame', id: 'a', x: 300, y: 400, width: 400, height: 500, photo: { uri: 'x.jpg', width: 10, height: 10 } }]);
    ed.run([{ type: 'duplicate', id: 'a', newId: 'b' }]);
    await new Promise((r) => setTimeout(r, 10));
    expect(describe).toHaveBeenCalledTimes(1);
    expect(ed.project.frames.map((f) => f.photo?.description)).toEqual(['About x.jpg', 'About x.jpg']);
    ed.undo();
    expect(ed.project.frames[0].photo?.description).toBe('About x.jpg');
    expect(ed.getState().history.past).toHaveLength(1);
    stop();
  });

  it('tells caption requests apart from adding a text box', () => {
    expect(isCaptionRequest('Write a caption for these photos')).toBe(true);
    expect(isCaptionRequest('suggest some hashtags')).toBe(true);
    expect(isCaptionRequest('caption ideas please')).toBe(true);
    expect(isCaptionRequest('add a caption "hello"')).toBe(false);
    expect(isCaptionRequest('add a caption saying hi')).toBe(false);
    expect(isCaptionRequest('move frame 1 left')).toBe(false);
  });

  it('answers a caption request from the photos', async () => {
    const ed = twoPhotos();
    ed.annotatePhoto('beach.jpg', { description: 'Waterfall over rocks', tags: ['waterfall'] });
    const reply = await ed.chat(createMockAiService(), 'write a caption');
    expect(reply).toMatch(/^Here's a caption:\n\nSlow days by the water/);
    expect(reply).toContain('#naturelovers');
    expect(validateCommands([], ed.project).errors).toEqual([]);
  });
});

describe('llama-server provider (for evals on a Mac)', () => {
  it('sends the same prompt and schema as the phone, and parses the reply', async () => {
    const { createServer } = await import('node:http');
    const { createServerAiService } = await import('../providers/server');
    let body: any;
    const srv = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        body = JSON.parse(raw);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ choices: [{ message: { content: '{"reply":"Deleted it.","commands":[{"type":"delete","id":"b"}]}' } }] }));
      });
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
    const port = (srv.address() as { port: number }).port;
    const ai = createServerAiService(MODEL_CONFIG, PROFILE, { url: `http://127.0.0.1:${port}`, readImage: async (u) => u });
    const ed = twoPhotos();
    const reply = await ed.chat(ai, 'delete the city one');
    srv.close();
    expect(reply).toBe('Deleted it.');
    expect(ed.project.frames.map((f) => f.id)).toEqual(['a']);
    expect(body.chat_template_kwargs).toEqual({ enable_thinking: false });
    expect(body.response_format.json_schema.schema.properties.commands.items.anyOf.length).toBeGreaterThan(5);
    expect(body.messages[0].content).toContain('"id":"b"');
  });
});
