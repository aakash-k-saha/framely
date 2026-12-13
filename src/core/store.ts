import { useSyncExternalStore } from 'react';
import type { AiService, Caption, PhotoDescription } from './ai';
import { captionTextCommand } from './caption';
import { expandMacros } from './layout';
import { isMagicRequest, makeItForMe } from './magic';
import { validateCommands, type Command } from './commands';
import { applyCommands } from './executor';
import { createHistory, push, redo as redoH, undo as undoH, type History } from './history';
import { newDesignId } from './ids';
import { toSnapshot } from './snapshot';
import { dumpRequest, dumpSpan, type DumpRange } from './dump';
import type { PostText, Project } from './types';

export interface ChatReply {
  text: string;
  /** Set when the reply is a caption the person can add to the design. */
  caption?: Caption;
  /** Something the app does outside the canvas, e.g. gather recent photos for a photo dump. */
  action?: { type: 'photo_dump'; range: DumpRange };
}

export interface EditorState {
  history: History;
  selectedId: string | null;
}

export function newProject(width = 1080, height = 1350, name = 'Untitled'): Project {
  return { id: newDesignId(), name, width, height, background: '#ffffff', frames: [] };
}

/** A copy of a design with a new id, named "<name> copy" (or "copy 2", "copy 3"… if taken). */
export function duplicateProject(p: Project, existingNames: string[] = []): Project {
  const base = `${p.name.replace(/ copy( \d+)?$/, '')} copy`;
  const taken = new Set(existingNames);
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base} ${i}`;
  return { ...p, id: newDesignId(), name, frames: p.frames.map((f) => ({ ...f, photo: f.photo ? { ...f.photo } : f.photo })) };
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
      const expanded = expandMacros(state.history.present, Array.isArray(commands) ? commands : []);
      const { commands: valid, errors: invalid } = validateCommands(expanded.commands, state.history.present);
      const errors = [...expanded.errors, ...invalid];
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
     * Fills in the preview of server photos (by photo id) once they are downloaded, on every frame and in
     * every undo state, without adding an undo step: the photo is the same, only now on the phone.
     */
    setPhotoUris(byId: Record<string, string>) {
      const fill = (p: Project): Project =>
        p.frames.some((f) => f.photo?.id && byId[f.photo.id] && f.photo.uri !== byId[f.photo.id])
          ? { ...p, frames: p.frames.map((f) => (f.photo?.id && byId[f.photo.id] ? { ...f, photo: { ...f.photo, uri: byId[f.photo.id]! } } : f)) }
          : p;
      const h = state.history;
      set({ ...state, history: { past: h.past.map(fill), present: fill(h.present), future: h.future.map(fill) } });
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
    /**
     * One chat turn: a caption request returns the caption (so the UI can offer to add it),
     * anything else becomes commands, applied as one undo step.
     */
    /** Sets the post caption without an undo step (it arrives after the design was made). */
    setPostQuietly(post: PostText) {
      set({ ...state, history: { ...state.history, present: { ...state.history.present, post } } });
    },
    async chatTurn(ai: AiService, message: string): Promise<ChatReply> {
      const range = dumpRequest(message);
      if (range) return { text: `Gathering photos from ${dumpSpan(range).label.toLowerCase()}…`, action: { type: 'photo_dump', range } };
      if (isMagicRequest(message)) return { text: (await makeItForMe(editor, ai, { prompt: message })).summary };
      if (isCaptionRequest(message)) {
        const photos = state.history.present.frames.flatMap((f) => (f.photo ? [f.photo] : []));
        if (!photos.length) return { text: 'Add some photos first, then I can write a caption for them.' };
        const notes = photos.map((p) => [p.description, p.tags?.join(', ')].filter(Boolean).join(' · ')).filter(Boolean);
        const cap = await ai.writeCaption({ photoUris: photos.map((p) => p.uri), prompt: message, notes });
        if (!cap.caption) return { text: "I couldn't write a caption this time. Try again, or tell me the mood you want." };
        return { text: `Here's a caption:\n\n${cap.caption}${cap.hashtags.length ? `\n\n${cap.hashtags.join(' ')}` : ''}`, caption: cap };
      }
      const snapshot = toSnapshot(state.history.present, state.selectedId ?? undefined);
      const res = await ai.parseCommands({ snapshot, message });
      if (!res.commands.length) return { text: res.reply };
      const { notes } = expandMacros(state.history.present, res.commands);
      const before = state.history.present;
      const errors = editor.run(res.commands);
      if (state.history.present === before) return { text: `I couldn't do that: ${errors[0] ?? 'nothing changed'}` };
      // A layout's note says what happened to extra photos, so it replaces the model's own reply.
      const text = notes.length ? notes.join(' ') : res.reply;
      return { text: errors.length ? `${text} (skipped: ${errors.join('; ')})` : text };
    },
    /** Sends a chat message and returns the reply text. */
    async chat(ai: AiService, message: string): Promise<string> {
      return (await editor.chatTurn(ai, message)).text;
    },
    /** Puts a caption from the assistant on the canvas as a text box, selected, as one undo step. */
    addCaption(caption: Caption): string {
      const cmd = captionTextCommand(state.history.present, caption);
      editor.run([cmd]);
      const id = (cmd as { id: string }).id;
      editor.select(id);
      return id;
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
