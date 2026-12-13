import { useState } from 'react';

/**
 * Resets a sheet's own state when it opens (or when what it shows changes): `reset` runs during the render
 * in which `key` changes to a value that isn't null, false or undefined. This is React's "adjust state while
 * rendering" pattern, so the sheet never draws one frame with stale state, unlike a reset in an effect.
 */
export function useResetOn(key: unknown, reset: () => void): void {
  const [last, setLast] = useState<unknown>(key);
  if (!Object.is(key, last)) {
    setLast(key);
    if (key !== null && key !== false && key !== undefined) reset();
  }
}
