import { describe, expect, it, vi } from 'vitest';

// A tiny in-memory stand-in for expo-file-system's File and Directory.
const disk = new Map<string, { size: number; time: number }>();
let clock = 0;
vi.mock('expo-file-system', () => {
  class File {
    name: string;
    constructor(_dir: unknown, name: string) { this.name = name; }
    get exists() { return disk.has(this.name); }
    get uri() { return `file:///cache/${this.name}`; }
    get size() { return disk.get(this.name)?.size ?? null; }
    get modificationTime() { return disk.get(this.name)?.time ?? null; }
    delete() { disk.delete(this.name); }
    static async downloadFileAsync(_url: string, f: File) { disk.set(f.name, { size: 100, time: ++clock }); return f; }
  }
  class Directory {
    get exists() { return true; }
    create() {}
    delete() { disk.clear(); }
    list() { return [...disk.keys()].map((k) => new File(null, k)); }
  }
  return { File, Directory, Paths: { cache: '/cache' } };
});

describe('photo cache on the phone', () => {
  it('stays under its limit by removing the oldest files, never one used since the app started', async () => {
    const files = await import('../photoFiles');
    for (const k of ['a', 'b', 'c', 'd']) disk.set(k, { size: 100, time: ++clock });
    expect(files.cachedUri('a')).toBe('file:///cache/a'); // on screen now
    expect(files.trimCache(350, 250)).toBe(2);
    expect([...disk.keys()].sort()).toEqual(['a', 'd']);
    expect(files.trimCache(350, 250)).toBe(0); // under the limit: nothing to do
    await files.download('http://s3/e', 'e');
    expect(disk.has('e')).toBe(true);
  });
});
