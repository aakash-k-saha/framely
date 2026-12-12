import { newProject, type Project } from '../core';
import { samplePhoto } from './samples';

/** Sample designs so the home screen isn't empty on first launch. */
export function sampleDesigns(): Project[] {
  const a = newProject(1080, 1350, 'Greenhouse days');
  a.background = '#EFEBE4';
  a.frames = [
    { id: 'a1', x: 345, y: 500, width: 560, height: 700, rotation: -3, photo: samplePhoto('greenhouse') },
    { id: 'a2', x: 765, y: 760, width: 480, height: 636, rotation: 4, photo: samplePhoto('reddress') },
    { id: 'a3', x: 400, y: 1060, width: 360, height: 453, rotation: 2, photo: samplePhoto('leafeye') },
  ];
  const b = newProject(1080, 1080, 'Spring walks');
  b.frames = [
    { id: 'b1', x: 275, y: 540, width: 510, height: 1040, rotation: 0, photo: samplePhoto('tulips') },
    { id: 'b2', x: 805, y: 275, width: 510, height: 510, rotation: 0, photo: samplePhoto('blossom') },
    { id: 'b3', x: 805, y: 805, width: 510, height: 510, rotation: 0, photo: samplePhoto('waterfall') },
  ];
  const c = newProject(1080, 1920, 'Red in the city');
  c.background = '#141416';
  c.frames = [
    { id: 'c1', x: 540, y: 740, width: 1000, height: 1325, rotation: 0, photo: samplePhoto('reddress') },
    { id: 'c2', x: 540, y: 1650, width: 1000, height: 420, rotation: 0, photo: samplePhoto('portrait') },
  ];
  const d = newProject(1080, 1350, 'Into the green');
  d.frames = [
    { id: 'd1', x: 540, y: 675, width: 1080, height: 1350, rotation: 0, photo: samplePhoto('window') },
    { id: 'd2', x: 760, y: 1000, width: 400, height: 520, rotation: 0, photo: samplePhoto('cactus') },
  ];
  return [a, b, c, d].map((p) => ({ ...p, sample: true }));
}
