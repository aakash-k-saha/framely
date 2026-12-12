let counter = 0;

/** Short unique ids for frames and projects. Kept free of native modules so core runs anywhere. */
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
