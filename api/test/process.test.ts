import { readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { processPhoto, sniffType } from '../src/photos/process';

const jpeg = (w: number, h: number, orientation?: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: '#c0603a' } }).jpeg().withMetadata(orientation ? { orientation } : {}).toBuffer();

describe('photo processing', () => {
  it('knows a photo by its bytes, not its name', async () => {
    expect(sniffType(await jpeg(10, 10))).toBe('image/jpeg');
    expect(sniffType(await sharp({ create: { width: 4, height: 4, channels: 3, background: '#000' } }).png().toBuffer())).toBe('image/png');
    expect(sniffType(readFileSync(new URL('./fixtures/sample.heic', import.meta.url)))).toBe('image/heic');
    expect(sniffType(Buffer.from('<html>not a photo</html>'))).toBeNull();
  });

  it('makes thumb, preview and large sizes, never larger than the original', async () => {
    const r = await processPhoto(await jpeg(4032, 3024));
    expect(r).toMatchObject({ contentType: 'image/jpeg', width: 4032, height: 3024 });
    expect(r.sizes.map((s) => [s.size, s.width, s.height])).toEqual([['thumb', 384, 288], ['preview', 1440, 1080], ['large', 4032, 3024]]);
    for (const s of r.sizes) expect(sniffType(s.body)).toBe('image/jpeg');
  });

  it('turns a photo upright from its EXIF orientation', async () => {
    const r = await processPhoto(await jpeg(400, 300, 6));
    expect([r.width, r.height]).toEqual([300, 400]);
  });

  it('reads iPhone HEIC photos', async () => {
    const r = await processPhoto(readFileSync(new URL('./fixtures/sample.heic', import.meta.url)));
    expect(r).toMatchObject({ contentType: 'image/heic', width: 1200, height: 900 });
    expect(r.sizes[0]).toMatchObject({ size: 'thumb', width: 384, height: 288 });
  });

  it('refuses what is not a photo, and pixel bombs', async () => {
    await expect(processPhoto(Buffer.from('GIF89a....'))).rejects.toMatchObject({ code: 'PHOTO_TYPE_NOT_SUPPORTED' });
    // A small PNG whose header claims 20000 x 20000 pixels.
    const bomb = Buffer.from(await sharp({ create: { width: 8, height: 8, channels: 3, background: '#000' } }).png().toBuffer());
    bomb.writeUInt32BE(20000, 16);
    bomb.writeUInt32BE(20000, 20);
    bomb.writeUInt32BE(crc32(bomb.subarray(12, 29)), 29);
    await expect(processPhoto(bomb)).rejects.toMatchObject({ code: 'PHOTO_TOO_LARGE' });
  });
});
