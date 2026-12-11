import { useSyncExternalStore } from 'react';
import type { AiService } from './ai';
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
    /** Sends a chat message to the AI service and applies its commands as one undo step. */
    async chat(ai: AiService, message: string): Promise<string> {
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

export function useEditor<T>(editor: Editor, pick: (s: EditorState) => T): T {
  return useSyncExternalStore(editor.subscribe, () => pick(editor.getState()));
}

export type { Command };
