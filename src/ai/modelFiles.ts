import type { ModelConfig } from './config';

export interface ModelFiles {
  model: string;
  visionProjector: string | null;
}

/**
 * Picks the model files from the given folders (the app only passes its bundle's models folder).
 * The configured names win; otherwise any language-model .gguf and any mmproj .gguf will do,
 * so a file downloaded under a slightly different name still loads.
 */
export function pickModelFiles(folders: { dir: string; files: string[] }[], cfg: Pick<ModelConfig, 'modelFile' | 'visionProjectorFile'>): ModelFiles | null {
  const base = (p: string) => p.split('/').pop()!;
  const isGguf = (f: string) => f.toLowerCase().endsWith('.gguf');
  const isProj = (f: string) => /mmproj|projector/i.test(f);
  const join = (dir: string, f: string) => `${dir.replace(/\/$/, '')}/${f}`;
  const find = (want: string, ok: (f: string) => boolean): string | null => {
    for (const { dir, files } of folders) if (files.includes(want)) return join(dir, want);
    for (const { dir, files } of folders) {
      const f = [...files].sort().find((x) => isGguf(x) && ok(x));
      if (f) return join(dir, f);
    }
    return null;
  };
  const model = find(base(cfg.modelFile), (f) => !isProj(f));
  if (!model) return null;
  return { model, visionProjector: find(base(cfg.visionProjectorFile), isProj) };
}
