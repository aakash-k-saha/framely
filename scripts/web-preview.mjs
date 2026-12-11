// Makes the Expo web export work from any folder (such as a hosted preview):
// absolute "/..." paths become relative, so the page finds its own files, and
// _expo/ is renamed to static/ because some hosts reserve names starting with "_".
import { readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = process.argv[2] ?? 'dist';

// On a wide screen, show the app inside an iPhone 14 Plus (428 x 926 pt). On a phone it fills the screen.
const DEVICE_CSS = `
      @media (min-width: 601px) {
        body { display: flex; align-items: center; justify-content: center; background: #1d1833; min-height: 100%; }
        .device { position: relative; width: 428px; height: 926px; max-height: calc(100vh - 32px); border-radius: 56px;
          border: 12px solid #0b0a10; box-shadow: 0 0 0 2px #3a364a, 0 30px 80px rgba(0,0,0,.5); overflow: hidden; background: #f6f4fb; flex: none; }
        .device #root { height: 100%; }
        .island { position: absolute; top: 11px; left: 50%; width: 126px; height: 37px; margin-left: -63px; border-radius: 20px; background: #000; z-index: 10; pointer-events: none; }
        .home { position: absolute; bottom: 8px; left: 50%; width: 140px; height: 5px; margin-left: -70px; border-radius: 3px; background: #1d1833; z-index: 10; pointer-events: none; }
      }
      @media (max-width: 600px) { .device { height: 100%; } .island, .home { display: none; } }`;
const html = join(dist, 'index.html');
writeFileSync(
  html,
  readFileSync(html, 'utf8')
    .replace(/(src|href)="\/(?!\/)/g, '$1="./')
    .replace('./_expo/static/', './static/')
    .replace('</style>', DEVICE_CSS + '\n    </style>')
    .replace('<div id="root"></div>', '<div class="device"><div id="root"></div><div class="island"></div><div class="home"></div></div>')
    .replace('<title>Framely</title>', '<title>Framely</title>\n    <meta name="claude:search" content="Framely, a phone photo-collage editor for Instagram posts and stories. Add photos as frames on a canvas, drag them around, switch formats and edit by chatting. Live preview of the app while it is being built." />'),
);
renameSync(join(dist, '_expo/static'), join(dist, 'static'));
const jsDir = join(dist, 'static/js/web');
for (const f of readdirSync(jsDir)) {
  const p = join(jsDir, f);
  // Images and fonts are referenced as "/assets/..." in the bundle.
  writeFileSync(p, readFileSync(p, 'utf8').replace(/(["'])\/assets\//g, '$1./assets/'));
}
console.log('web preview ready in', dist);
