import { isAiUnavailable, type AiService } from './ai';
import type { Editor } from './store';

/**
 * Background photo analysis (PRD 5.6): when a photo without a description lands on the canvas,
 * the AI reads it once and the description and tags are stored with the project. Chat can then
 * find "the beach photo". One photo at a time, and each photo is tried once per session.
 */
export function startPhotoAnalysis(editor: Editor, ai: AiService, onError?: (e: unknown) => void): () => void {
  const tried = new Set<string>();
  let running = false;
  let stopped = false;

  const next = (): string | null => {
    for (const f of editor.project.frames) {
      const p = f.photo;
      if (p && !p.description && !tried.has(p.uri)) return p.uri;
    }
    return null;
  };

  async function pump() {
    if (running) return;
    running = true;
    try {
      for (let uri = next(); uri && !stopped; uri = next()) {
        tried.add(uri);
        try {
          const info = await ai.describePhoto(uri);
          if (!stopped) editor.annotatePhoto(uri, info);
        } catch (e) {
          onError?.(e);
          // The model can't run: stop here instead of failing once per photo.
          if (isAiUnavailable(e)) stopped = true;
        }
      }
    } finally {
      running = false;
    }
  }

  const off = editor.subscribe(() => void pump());
  void pump();
  return () => {
    stopped = true;
    off();
  };
}
