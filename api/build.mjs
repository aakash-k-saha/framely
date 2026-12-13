// Bundles the API into dist/main.js, and the content publisher into dist/publish.js. The shared package (TypeScript source) is bundled in;
// every other dependency stays in node_modules.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const external = Object.keys(pkg.dependencies).filter((d) => d !== '@framely/shared');

await build({
  entryPoints: { main: 'src/main.ts', publish: 'src/content/publish.ts' },
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  sourcemap: true,
  external,
  define: { API_VERSION: JSON.stringify(pkg.version) },
});
