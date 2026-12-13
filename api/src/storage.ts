import {
  AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateMultipartUploadCommand, DeleteObjectsCommand,
  GetObjectCommand, ListPartsCommand, PutObjectCommand, S3Client, UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Config } from './config';
import { timed } from './timing';

/** Signed links to read a photo size last 5 minutes (PRD 9); upload links last long enough for a slow part. */
export const READ_LINK_SECONDS = 5 * 60;
export const UPLOAD_LINK_SECONDS = 15 * 60;

// Checksums only when S3 requires them: by default the SDK signs a checksum of an empty body into
// presigned part links, and the phone's real bytes then fail it.
const client = (c: Config['s3'], endpoint: string) =>
  new S3Client({
    endpoint, region: c.region, forcePathStyle: c.forcePathStyle,
    credentials: { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey },
    requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
  });

/**
 * The private photo bucket. The API talks to storage at `endpoint`; links for the phone are
 * signed for `publicEndpoint`, the address the phone can reach.
 */
export function createStorage(c: Config['s3']) {
  const s3 = client(c, c.endpoint);
  const signer = client(c, c.publicEndpoint);
  const Bucket = c.bucket;
  return {
    async startUpload(key: string, contentType: string) {
      const r = await timed('storage', () => s3.send(new CreateMultipartUploadCommand({ Bucket, Key: key, ContentType: contentType })));
      if (!r.UploadId) throw new Error('storage gave no upload id');
      return r.UploadId;
    },
    partLink: (key: string, uploadId: string, partNumber: number) =>
      getSignedUrl(signer, new UploadPartCommand({ Bucket, Key: key, UploadId: uploadId, PartNumber: partNumber }), { expiresIn: UPLOAD_LINK_SECONDS }),
    async uploadedParts(key: string, uploadId: string) {
      const r = await timed('storage', () => s3.send(new ListPartsCommand({ Bucket, Key: key, UploadId: uploadId, MaxParts: 1000 })));
      return (r.Parts ?? []).map((p) => ({ partNumber: p.PartNumber!, etag: p.ETag!, bytes: p.Size ?? 0 }));
    },
    async finishUpload(key: string, uploadId: string, parts: { partNumber: number; etag: string }[]) {
      await timed('storage', () =>
        s3.send(new CompleteMultipartUploadCommand({ Bucket, Key: key, UploadId: uploadId, MultipartUpload: { Parts: parts.map((p) => ({ PartNumber: p.partNumber, ETag: p.etag })) } })),
      );
    },
    async abortUpload(key: string, uploadId: string) {
      await timed('storage', () => s3.send(new AbortMultipartUploadCommand({ Bucket, Key: key, UploadId: uploadId })));
    },
    async get(key: string): Promise<Buffer> {
      return timed('storage', async () => {
        const r = await s3.send(new GetObjectCommand({ Bucket, Key: key }));
        return Buffer.from(await r.Body!.transformToByteArray());
      });
    },
    /** The object as a stream, for the data export (originals are not loaded into memory). */
    async stream(key: string): Promise<NodeJS.ReadableStream> {
      const r = await s3.send(new GetObjectCommand({ Bucket, Key: key }));
      return r.Body as NodeJS.ReadableStream;
    },
    async put(key: string, body: Buffer, contentType: string) {
      await timed('storage', () => s3.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType })));
    },
    readLink: (key: string) => getSignedUrl(signer, new GetObjectCommand({ Bucket, Key: key }), { expiresIn: READ_LINK_SECONDS }),
    async remove(keys: string[]) {
      for (let i = 0; i < keys.length; i += 1000) {
        const chunk = keys.slice(i, i + 1000);
        await timed('storage', () => s3.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects: chunk.map((Key) => ({ Key })), Quiet: true } })));
      }
    },
    destroy() {
      s3.destroy();
      signer.destroy();
    },
  };
}

export type Storage = ReturnType<typeof createStorage>;
