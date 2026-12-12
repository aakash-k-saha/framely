import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { REVEAL_FPS, revealFrameCount, type Project, type RevealStyle } from '../../core';
import { prepareReveal } from './render';

export const VIDEO_SAVE_LABEL = 'Download video';

/**
 * In the preview the same frames are encoded by the browser (WebCodecs) into an MP4.
 * On the iPhone, AVFoundation does this instead. Returns a blob: url.
 */
export async function makeRevealVideo(p: Project, onProgress: (k: number) => void, isCancelled: () => boolean = () => false, style: RevealStyle = 'build'): Promise<string> {
  if (typeof VideoEncoder === 'undefined') throw new Error('This browser cannot make videos. On iPhone the video is made on the phone.');
  const r = await prepareReveal(p, 1, style);
  const base = { width: r.width, height: r.height, bitrate: 8_000_000, framerate: REVEAL_FPS };
  const candidates: { codec: string; mux: 'avc' | 'vp9' }[] = [{ codec: 'avc1.640028', mux: 'avc' }, { codec: 'avc1.4d0028', mux: 'avc' }, { codec: 'vp09.00.40.08', mux: 'vp9' }];
  let chosen: (typeof candidates)[number] | null = null;
  for (const c of candidates) {
    if ((await VideoEncoder.isConfigSupported({ ...base, codec: c.codec })).supported) { chosen = c; break; }
  }
  if (!chosen) throw new Error('This browser has no video encoder. On iPhone the video is made on the phone.');
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: chosen.mux, width: r.width, height: r.height, frameRate: REVEAL_FPS }, fastStart: 'in-memory' });
  let failure: unknown = null;
  const encoder = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { failure = e; } });
  encoder.configure({ ...base, codec: chosen.codec });
  const n = revealFrameCount();
  for (let i = 0; i < n; i++) {
    if (isCancelled() || failure) break;
    const px = r.rgba(i / REVEAL_FPS);
    if (!px) throw new Error('Could not draw a frame');
    const frame = new VideoFrame(px, { format: 'RGBA', codedWidth: r.width, codedHeight: r.height, timestamp: Math.round((i * 1e6) / REVEAL_FPS), duration: Math.round(1e6 / REVEAL_FPS) });
    encoder.encode(frame, { keyFrame: i % REVEAL_FPS === 0 });
    frame.close();
    onProgress((i + 1) / n);
    if (encoder.encodeQueueSize > 6) await new Promise((res) => setTimeout(res, 0));
  }
  await encoder.flush();
  encoder.close();
  if (failure) throw failure instanceof Error ? failure : new Error(String(failure));
  if (isCancelled()) throw new Error('Cancelled');
  muxer.finalize();
  return URL.createObjectURL(new Blob([muxer.target.buffer], { type: 'video/mp4' }));
}

export async function saveVideo(uri: string, name = 'Framely'): Promise<string> {
  const a = document.createElement('a');
  a.href = uri;
  a.download = `${name.replace(/[^\w-]+/g, '-') || 'Framely'}-reveal.mp4`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return 'Downloaded';
}

export async function shareVideo(): Promise<boolean> {
  throw new Error('In the preview the video downloads. On iPhone this opens the share sheet.');
}
