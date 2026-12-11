import { useSyncExternalStore } from 'react';
import type { AiService, PhotoDescription } from './ai';
import { validateCommands, type Command } from './commands';
import { applyCommands } from './executor';
import { createHistory, push, redo as redoH, undo as undoH, type History } from './history';
import { newId } from './ids';
import { toSnapshot } from './snapshot';
import type { Project } from './types';

export interface EditorState {
  history: History;
  selectedId: string | null;
}

export function newProject(width = 1080, height = 1350, name = 'Untitled'): Project {
  return { id: newId('p'), name, width, height, background: '#ffffff', frames: [] };
}

/** A copy of a design with a new id, named "<name> copy" (or "copy 2", "copy 3"… if taken). */
export function duplicateProject(p: Project, existingNames: string[] = []): Project {
  const base = `${p.name.replace(/ copy( \d+)?$/, '')} copy`;
  const taken = new Set(existingNames);
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base} ${i}`;
  return { ...p, id: newId('p'), name, frames: p.frames.map((f) => ({ ...f, photo: f.photo ? { ...f.photo } : f.photo })) };
}

/** A small store: the single place where edits happen. UI and chat both call into it. */
export function createEditor(initial: Project = newProject()) {
  let state: EditorState = { history: createHistory(initial), selectedId: null };
  const listeners = new Set<() => void>();
  const set = (next: EditorState) => {
    state = next;
    listeners.forEach((l) => l());
  };

  const editor = {
    getState: () => state,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    get project() {
      return state.history.present;
    },
    /** Validates and applies commands as one undo step. Returns validation errors, if any. */
    run(commands: unknown[]): string[] {
      const { commands: valid, errors } = validateCommands(commands, state.history.present);
      if (valid.length) {
        const next = applyCommands(state.history.present, valid);
        const exists = state.selectedId && next.frames.some((f) => f.id === state.selectedId);
        set({ history: push(state.history, next), selectedId: exists ? state.selectedId : null });
      }
      return errors;
    },
    select(id: string | null) {
      if (id !== state.selectedId) set({ ...state, selectedId: id });
    },
    undo() {
      set({ ...state, history: undoH(state.history) });
    },
    redo() {
      set({ ...state, history: redoH(state.history) });
    },
    /**
     * Stores what the AI saw in a photo on every frame that shows it, in every undo state,
     * without adding an undo step: it describes the photo, it is not an edit.
     */
    annotatePhoto(uri: string, info: PhotoDescription) {
      if (!info.description && !info.tags.length) return;
      const tag = (p: Project): Project =>
        p.frames.some((f) => f.photo?.uri === uri)
          ? { ...p, frames: p.frames.map((f) => (f.photo?.uri === uri ? { ...f, photo: { ...f.photo, description: info.description, tags: info.tags } } : f)) }
          : p;
      const h = state.history;
      set({ ...state, history: { past: h.past.map(tag), present: tag(h.present), future: h.future.map(tag) } });
    },
    /** Sends a chat message to the AI service and applies its commands as one undo step. */
    async chat(ai: AiService, message: string): Promise<string> {
      if (isCaptionRequest(message)) {
        const photos = state.history.present.frames.flatMap((f) => (f.photo ? [f.photo] : []));
        if (!photos.length) return 'Add some photos first, then I can write a caption for them.';
        const notes = photos.map((p) => [p.description, p.tags?.join(', ')].filter(Boolean).join(' · ')).filter(Boolean);
        const cap = await ai.writeCaption({ photoUris: photos.map((p) => p.uri), prompt: message, notes });
        if (!cap.caption) return "I couldn't write a caption this time. Try again, or tell me the mood you want.";
        return `Here's a caption:\n\n${cap.caption}${cap.hashtags.length ? `\n\n${cap.hashtags.join(' ')}` : ''}`;
      }
      const snapshot = toSnapshot(state.history.present, state.selectedId ?? undefined);
      const res = await ai.parseCommands({ snapshot, message });
      if (!res.commands.length) return res.reply;
      const errors = editor.run(res.commands);
      if (errors.length === res.commands.length) return `I couldn't do that: ${errors[0]}`;
      return errors.length ? `${res.reply} (skipped: ${errors.join('; ')})` : res.reply;
    },
  };
  return editor;
}

export type Editor = ReturnType<typeof createEditor>;

/**
 * "Write a caption", "suggest hashtags", "caption ideas": a request for caption text in the
 * chat, not a text box on the canvas ("add a caption 'hello'" adds a text box instead).
 */
export function isCaptionRequest(message: string): boolean {
  const t = message.toLowerCase();
  if (/["'“‘]/.test(t) && /\badd\b/.test(t)) return false;
  return /\bhashtags?\b/.test(t) || (/\bcaptions?\b/.test(t) && /\b(write|suggest|give|need|make|ideas?|come up|help|generate|create)\b/.test(t) && !/\badd\b/.test(t));
}

export function useEditor<T>(editor: Editor, pick: (s: EditorState) => T): T {
  return useSyncExternalStore(editor.subscribe, () => pick(editor.getState()));
}

export type { Command };
