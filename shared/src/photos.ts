import { z } from 'zod';

/** The upload is split into parts of this size, so a dropped connection only repeats one part. */
export const PHOTO_PART_BYTES = 8 * 1024 * 1024;
/** Not a limit people meet: a 48 MP HEIC is about 10 MB and a ProRAW-sized JPEG under 100 MB. */
export const PHOTO_MAX_BYTES = 256 * 1024 * 1024;

export const PhotoContentType = z.enum(['image/jpeg', 'image/png', 'image/heic']);

export const StartPhotoUpload = z.object({
  contentType: PhotoContentType,
  bytes: z.number().int().positive().max(PHOTO_MAX_BYTES),
});

export const PhotoSizeName = z.enum(['thumb', 'preview', 'large', 'original']);
export type PhotoSizeName = z.infer<typeof PhotoSizeName>;

/** One stored size, with a link that works for 5 minutes. */
export const PhotoSize = z.object({ url: z.url(), width: z.number().int(), height: z.number().int(), bytes: z.number().int(), expiresAt: z.iso.datetime() });

export const Photo = z.object({
  id: z.uuid(),
  status: z.enum(['uploading', 'processing', 'ready', 'failed']),
  contentType: z.string().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  bytes: z.number().int().nullable(),
  /** Set when status is failed: an error code from the shared catalogue. */
  failureCode: z.string().nullable(),
  sizes: z.partialRecord(PhotoSizeName, PhotoSize),
  createdAt: z.iso.datetime(),
});
export type Photo = z.infer<typeof Photo>;

export const PhotoUploadResponse = z.object({ photo: Photo, partBytes: z.number().int(), partCount: z.number().int() });
export const PartLinksRequest = z.object({ partNumbers: z.array(z.number().int().min(1).max(10000)).min(1).max(100) });
export const PartLinksResponse = z.object({ links: z.array(z.object({ partNumber: z.number().int(), url: z.url(), expiresAt: z.iso.datetime() })) });
export const UploadedPart = z.object({ partNumber: z.number().int().min(1), etag: z.string().min(1) });
export const UploadedPartsResponse = z.object({ parts: z.array(UploadedPart.extend({ bytes: z.number().int() })) });
export const CompletePhotoUpload = z.object({ parts: z.array(UploadedPart).min(1).max(10000) });
export const PhotoIdParams = z.object({ id: z.uuid() });
