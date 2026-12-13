/// <reference types="node" />
/**
 * Scores the assistant on the eval set (src/ai/eval/cases.ts).
 *
 *   npx tsx scripts/eval.ts                 # the built-in rules (no model)
 *   npx tsx scripts/eval.ts --server http://127.0.0.1:8080
 *
 * For the real model, start llama.cpp's server on a Mac with the same files the phone uses:
 *   llama-server -m models/<model>.gguf --mmproj models/<mmproj>.gguf -c 4096 --port 8080
 *
 * Writes eval-results/<date>-<provider>.md and .json. Add --describe to also check photo
 * descriptions against the sample photos (needs --mmproj).
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MODEL_CONFIG } from '../src/ai/config';
import { CASES, HELD_OUT } from '../src/ai/eval/cases';
import { reportMarkdown, runEval } from '../src/ai/eval/run';
import { createMockAiService } from '../src/ai/providers/mock';
import { createServerAiService } from '../src/ai/providers/server';
import { contentBody } from '../api/src/content/source';

const args = process.argv.slice(2);
const server = args.includes('--server') ? args[args.indexOf('--server') + 1] : null;
const root = join(__dirname, '..');
const readImage = async (uri: string) => `data:image/jpeg;base64,${readFileSync(join(root, 'api/content/assets/samples', uri)).toString('base64')}`;
// The prompts and settings the next content release publishes for this model.
const profile = contentBody().ai.find((p) => p.model === MODEL_CONFIG.name);
if (server && !profile) throw new Error(`api/src/content/source has no AI profile for ${MODEL_CONFIG.name}`);
const ai = server && profile ? createServerAiService(MODEL_CONFIG, profile, { url: server, readImage }) : createMockAiService();

/** Sample photos and words a good description should contain (at least one of each group). */
const PHOTOS: [string, string[][]][] = [
  ['waterfall.jpg', [['waterfall', 'water', 'falls']]],
  ['tulips.jpg', [['tulip', 'tulips', 'flower', 'flowers']]],
  ['blossom.jpg', [['blossom', 'cherry', 'pink', 'flowers', 'flower']]],
  ['reddress.jpg', [['woman', 'person', 'girl', 'lady'], ['red', 'dress']]],
  ['cactus.jpg', [['cactus', 'cacti', 'succulent']]],
  ['lake.jpg', [['lake', 'water', 'pond'], ['lotus', 'leaves', 'lily', 'lilies', 'sky']]],
];

async function main() {
  const progress = (r: { pass: boolean; id: string }, i: number) => process.stdout.write(`${r.pass ? '.' : 'x'}${(i + 1) % 50 === 0 ? '\n' : ''}`);
  const main = await runEval(ai, CASES, progress);
  process.stdout.write('\n');
  const held = await runEval(ai, HELD_OUT, progress);
  process.stdout.write('\n');
  let md = `${reportMarkdown(main)}\n---\n\n${reportMarkdown(held).replace('# Assistant eval:', '# Held-out phrasings:')}`;

  if (args.includes('--describe') && server) {
    const rows: string[] = [];
    let ok = 0;
    for (const [file, groups] of PHOTOS) {
      const t0 = Date.now();
      const d = await ai.describePhoto(file);
      const words = `${d.description} ${d.tags.join(' ')}`.toLowerCase();
      const pass = groups.every((g) => g.some((w) => words.includes(w)));
      if (pass) ok++;
      rows.push(`| ${file} | ${pass ? 'yes' : 'no'} | ${d.description.replace(/\|/g, '/')} | ${d.tags.join(', ')} | ${Date.now() - t0} ms |`);
    }
    md += `\n---\n\n# Photo descriptions: ${ok} of ${PHOTOS.length}\n\n| Photo | Right | Description | Tags | Time |\n| --- | --- | --- | --- | --- |\n${rows.join('\n')}\n`;
  }

  const dir = join(root, 'eval-results');
  mkdirSync(dir, { recursive: true });
  const name = `${new Date().toISOString().slice(0, 10)}-${server ? 'model' : 'rules'}`;
  writeFileSync(join(dir, `${name}.md`), md);
  writeFileSync(join(dir, `${name}.json`), JSON.stringify({ main, held }, null, 2));
  console.log(`${main.passed}/${main.total} on the eval set, ${held.passed}/${held.total} held out. Report: eval-results/${name}.md`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
