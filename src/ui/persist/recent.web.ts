import type { Photo } from '../../core';

/** The web preview (development only, D-8) has no photo library, so it can't make a dump. */
export async function photosForDump(_from: number, _to: number, _max: number): Promise<Photo[]> {
  throw new Error("The web preview can't read a photo library. Make a dump on your phone, or choose photos yourself.");
}
