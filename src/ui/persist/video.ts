import { File, Paths } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { FramelyVideo } from '../../../modules/framely-video';
import { REVEAL_FPS, revealFrameCount, type Project, type RevealStyle } from '../../core';
import { prepareReveal } from './render';

export const VIDEO_SAVE_LABEL = 'Save video to Photos';

/**
 * The before and after reveal as an MP4, made on the phone: each frame is drawn with Skia
 * (the same renderer as image export) and handed to AVFoundation's H.264 encoder.
 * Returns the file's uri. `onProgress` gets 0 to 1.
 */
export async function makeRevealVideo(p: Project, onProgress: (k: number) => void, isCancelled: () => boolean = () => false, style: RevealStyle = 'build'): Promise<string> {
  if (!FramelyVideo) throw new Error('Video export needs the latest Framely build.');
  const r = await prepareReveal(p, 1, style);
  const file = new File(Paths.cache, `${p.name.replace(/[^\w-]+/g, '-') || 'Framely'}-reveal.mp4`);
  await FramelyVideo.start(file.uri, r.width, r.height, REVEAL_FPS);
  const n = revealFrameCount();
  try {
    for (let i = 0; i < n; i++) {
      if (isCancelled()) { await FramelyVideo.cancel(); throw new Error('Cancelled'); }
      await FramelyVideo.append(r.jpeg(i / REVEAL_FPS));
      onProgress((i + 1) / n);
    }
    return await FramelyVideo.finish();
  } catch (e) {
    await FramelyVideo.cancel().catch(() => undefined);
    throw e;
  }
}

export async function saveVideo(uri: string, _name?: string): Promise<string> {
  const perm = await requestPermissionsAsync(true);
  if (!perm.granted) throw new Error('Framely needs permission to add videos. You can allow it in Settings.');
  await Asset.create(uri);
  return 'Saved to Photos';
}

export async function shareVideo(uri: string, name: string): Promise<boolean> {
  if (!(await isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await shareAsync(uri, { mimeType: 'video/mp4', UTI: 'public.mpeg-4', dialogTitle: name });
  return true;
}
