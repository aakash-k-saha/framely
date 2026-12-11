// Makes the Expo web export work from any folder (such as a hosted preview):
// absolute "/..." paths become relative, so the page finds its own files, and
// _expo/ is renamed to static/ because some hosts reserve names starting with "_".
import { readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const html = join(dist, 'index.html');
writeFileSync(
  html,
  readFileSync(html, 'utf8')
    .replace(/(src|href)="\/(?!\/)/g, '$1="./')
    .replace('./_expo/static/', './static/')
    .replace('<title>Framely</title>', '<title>Framely</title>\n    <meta name="claude:search" content="Framely, a phone photo-collage editor for Instagram posts and stories. Add photos as frames on a canvas, drag them around, switch formats and edit by chatting. Live preview of the app while it is being built." />'),
);
renameSync(join(dist, '_expo/static'), join(dist, 'static'));
const jsDir = join(dist, 'static/js/web');
for (const f of readdirSync(jsDir)) {
  const p = join(jsDir, f);
  writeFileSync(p, readFileSync(p, 'utf8').replaceAll('uri:"/assets/', 'uri:"./assets/'));
}
console.log('web preview ready in', dist);
