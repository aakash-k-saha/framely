import { fetch as streamingFetch } from 'expo/fetch';
import { z } from 'zod';
import { API_URL, authorizedHeaders, dropAccessToken, myDeviceId } from './client';

/** A change made on another device (PRD 7.1, sync): the server's `change` event. */
const ChangeSchema = z.object({
  type: z.enum(['design.saved', 'design.deleted', 'photo.ready', 'photo.failed', 'photo.annotated']),
  id: z.string(),
  version: z.number().optional(),
  deviceId: z.string().nullable(),
});
export type Change = z.infer<typeof ChangeSchema>;

/**
 * Listens to the account's changes while the app is open. The server ends each stream after 15
 * minutes and the phone opens a new one with a fresh sign-in; a dropped connection is retried
 * with a growing pause. Changes this phone made itself are skipped.
 */
export function watchChanges(onChange: (c: Change) => void): () => void {
  let stopped = false;
  let abort: AbortController | null = null;
  let pause = 1000;

  const run = async () => {
    const me = await myDeviceId();
    while (!stopped) {
      try {
        abort = new AbortController();
        const res = await streamingFetch(`${API_URL}/events`, { headers: await authorizedHeaders(), signal: abort.signal });
        if (res.status === 401) dropAccessToken();
        if (!res.ok || !res.body) throw new Error(`events ${res.status}`);
        pause = 1000;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, i);
            buf = buf.slice(i + 2);
            const data = block.split('\n').find((l) => l.startsWith('data: '));
            if (!block.startsWith('event: change') || !data) continue;
            const parsed = ChangeSchema.safeParse(JSON.parse(data.slice(6)));
            if (parsed.success && parsed.data.deviceId !== me) onChange(parsed.data);
          }
        }
      } catch {
        if (stopped) return;
        await new Promise((r) => setTimeout(r, pause));
        pause = Math.min(pause * 2, 60_000);
      }
    }
  };
  void run();
  return () => {
    stopped = true;
    abort?.abort();
  };
}
