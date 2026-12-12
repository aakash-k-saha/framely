import { requireOptionalNativeModule } from 'expo-modules-core';

/**
 * The phone's H.264 encoder (AVFoundation), fed one JPEG frame at a time. Frames are drawn in
 * JS with the same Skia renderer as image export; this module only writes them into an MP4.
 */
interface FramelyVideo {
  /** Starts a new MP4 at a file path (file:// or plain), size in pixels (even), frames per second. */
  start(path: string, width: number, height: number, fps: number): Promise<void>;
  /** Adds the next frame, a base64 JPEG of exactly width × height. */
  append(jpegBase64: string): Promise<void>;
  /** Closes the file. Resolves with its path. */
  finish(): Promise<string>;
  /** Abandons the current file. */
  cancel(): Promise<void>;
}

export const FramelyVideo = requireOptionalNativeModule<FramelyVideo>('FramelyVideo');
