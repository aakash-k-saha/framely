import type { Sql } from 'postgres';
import { z } from 'zod';

const CHANNEL = 'framely_events';

/** A change one device made that the person's other devices should pick up (PRD 7.1, sync). */
export const ChangeEvent = z.object({
  type: z.enum(['design.saved', 'design.deleted', 'photo.ready', 'photo.failed', 'photo.annotated']),
  id: z.uuid(),
  version: z.number().int().optional(),
  /** The device that made the change, so it can skip its own echo. */
  deviceId: z.string().nullable(),
});
export type ChangeEvent = z.infer<typeof ChangeEvent>;

type Listener = (e: ChangeEvent) => void;

export interface Events {
  publish(userId: string, event: ChangeEvent): Promise<void>;
  subscribe(userId: string, fn: Listener): () => void;
  close(): Promise<void>;
}

/**
 * Change events through Postgres NOTIFY, so every API server hears every change. Each server
 * keeps one listening connection and hands events to the streams of that user open on it.
 */
export async function createEvents(sql: Sql): Promise<Events> {
  const listeners = new Map<string, Set<Listener>>();
  const sub = await sql.listen(CHANNEL, (payload) => {
    let msg: { userId: string; event: unknown };
    try {
      msg = JSON.parse(payload);
    } catch {
      return;
    }
    const parsed = ChangeEvent.safeParse(msg.event);
    if (!parsed.success) return;
    listeners.get(msg.userId)?.forEach((fn) => fn(parsed.data));
  });
  return {
    async publish(userId, event) {
      await sql`select pg_notify(${CHANNEL}, ${JSON.stringify({ userId, event })})`;
    },
    subscribe(userId, fn) {
      const set = listeners.get(userId) ?? new Set();
      set.add(fn);
      listeners.set(userId, set);
      return () => {
        set.delete(fn);
        if (!set.size) listeners.delete(userId);
      };
    },
    async close() {
      await sub.unlisten();
      listeners.clear();
    },
  };
}
