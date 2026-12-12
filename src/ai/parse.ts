import type { AiCommandResult, Caption, DesignPlan, PhotoDescription } from '../core';

/**
 * Small models do not always return clean JSON, even with a grammar: some wrap it in
 * a code fence, add a sentence before it, or emit a <think> block. These helpers find
 * the JSON object and coerce it to the shape the app expects, so a messy reply degrades
 * to "no commands" instead of an error.
 */
export function extractJson(text: string): unknown {
  const cleaned = text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^[\s\S]*?<\/think>/i, '') // a reply that starts mid-thought
    .replace(/```(?:json)?/gi, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    /* fall through to scanning */
  }
  // Scan for the first balanced {...}, respecting strings.
  for (let start = cleaned.indexOf('{'); start !== -1; start = cleaned.indexOf('{', start + 1)) {
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = start; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}' && --depth === 0) {
        try {
          return JSON.parse(cleaned.slice(start, i + 1));
        } catch {
          break;
        }
      }
    }
  }
  return null;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, max = 600): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strList = (v: unknown, max: number, len = 40): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && !!s.trim()).map((s) => s.trim().slice(0, len)).slice(0, max) : [];

export function toCommandResult(text: string): AiCommandResult {
  const o = obj(extractJson(text));
  const commands = Array.isArray(o.commands) ? o.commands.filter((c) => c && typeof c === 'object').slice(0, 20) : [];
  return { reply: str(o.reply) || (commands.length ? 'Done.' : "Sorry, I didn't catch that. Try \"move photo 1 to the left\"."), commands };
}

export function toPhotoDescription(text: string): PhotoDescription {
  const o = obj(extractJson(text));
  return { description: str(o.description, 200), tags: strList(o.tags, 6).map((t) => t.toLowerCase()) };
}

export function toCaption(text: string): Caption {
  const o = obj(extractJson(text));
  const hashtags = strList(o.hashtags, 8).map((h) => `#${h.replace(/^#+/, '').replace(/\s+/g, '')}`).filter((h) => h.length > 1);
  return { caption: str(o.caption, 400), hashtags };
}

/** A plan as the model wrote it; core's repairPlan fixes order and values afterwards. */
export function toPlan(text: string): Partial<DesignPlan> {
  return obj(extractJson(text)) as Partial<DesignPlan>;
}
