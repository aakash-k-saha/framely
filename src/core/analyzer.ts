import { isAiInterrupted, isAiUnavailable, type AiService, type PhotoDescription } from './ai';
import type { Editor } from './store';
import type { Photo } from './types';

/** When the person is using the screen (PRD 5.7). The UI provides it; tests use `alwaysIdle`. */
export interface Activity {
  /** Resolves once nobody has touched the screen for a while (3 seconds in the app). */
  whenIdle(): Promise<void>;
  /** Calls listener on every touch. Returns an unsubscribe function. */
  onTouch(listener: () => void): () => void;
}

export const alwaysIdle: Activity = { whenIdle: async () => {}, onTouch: () => () => {} };

export interface PhotoAnalysisOptions {
  /** Saves what the AI read to the server. The editor shows it only once it is saved. */
  save(photo: Photo, info: PhotoDescription): Promise<void>;
  activity?: Activity;
  /** Every failure, so it is shown or reported (PRD 8). */
  onError(e: unknown): void;
  /** The photos (by uri) still waiting to be read, for the frame spinners; empty once reading stops. */
  onPending?(uris: string[]): void;
}

/**
 * Background photo analysis (PRD 5.6, 5.7): when a photo without a description lands on the canvas,
 * the AI reads it once, the reading is saved to the server, and the editor stores it on every frame
 * that shows the photo. Chat can then find "the beach photo".
 *
 * - One photo at a time, and only while the person is idle: a touch stops the read, and the photo is
 *   read again at the next idle moment.
 * - Each photo is tried once per session otherwise; a model that can't run stops the reading.
 */
export function startPhotoAnalysis(editor: Editor, ai: AiService, opts: PhotoAnalysisOptions): () => void {
  const activity = opts.activity ?? alwaysIdle;
  const tried = new Set<string>();
  let running = false;
  let stopped = false;
  let lastPending = '';
  /** The photo being read now: still pending until its read ends. */
  let reading: string | null = null;

  const pending = (): string[] => {
    if (stopped) return [];
    const uris = new Set<string>();
    for (const f of editor.project.frames) {
      const p = f.photo;
      if (p && p.uri && !p.description && (!tried.has(p.uri) || p.uri === reading)) uris.add(p.uri);
    }
    return [...uris];
  };
  const tellPending = () => {
    const now = pending();
    const key = now.join('\n');
    if (key !== lastPending) {
      lastPending = key;
      opts.onPending?.(now);
    }
  };

  const next = (): Photo | null => {
    for (const f of editor.project.frames) {
      const p = f.photo;
      // A photo whose preview is still on its way has no uri yet; it is read once it arrives.
      if (p && p.uri && !p.description && !tried.has(p.uri)) return p;
    }
    return null;
  };

  async function pump() {
    if (running) return;
    running = true;
    try {
      for (;;) {
        if (!next() || stopped) return;
        await activity.whenIdle();
        const photo = next();
        if (!photo || stopped) return;
        tried.add(photo.uri);
        reading = photo.uri;
        const touch = new AbortController();
        const off = activity.onTouch(() => touch.abort());
        try {
          const info = await ai.describePhoto(photo.uri, { signal: touch.signal });
          if (stopped) return;
          if (info.description || info.tags.length) {
            await opts.save(photo, info);
            editor.annotatePhoto(photo.uri, info);
          }
        } catch (e) {
          if (isAiInterrupted(e)) {
            tried.delete(photo.uri); // read it again when the person is idle
            continue;
          }
          opts.onError(e);
          // The model can't run: stop here instead of failing once per photo.
          if (isAiUnavailable(e)) stopped = true;
        } finally {
          reading = null;
          off();
          tellPending();
        }
      }
    } finally {
      running = false;
      tellPending();
    }
  }

  const off = editor.subscribe(() => {
    tellPending();
    void pump();
  });
  tellPending();
  void pump();
  return () => {
    stopped = true;
    off();
  };
}
