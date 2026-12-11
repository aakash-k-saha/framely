import { newProject, type Project } from '../core';
import { samplePhoto } from './samples';

/** Sample designs so the home screen isn't empty on first launch. Marked as samples in the UI. */
export function sampleDesigns(): Project[] {
  const a = newProject(1080, 1350, 'Summer trip');
  a.background = '#F4F1EC';
  a.frames = [
    { id: 's1', x: 330, y: 470, width: 520, height: 650, rotation: -4, photo: samplePhoto(0) },
    { id: 's2', x: 760, y: 900, width: 520, height: 650, rotation: 5, photo: samplePhoto(2) },
  ];
  const b = newProject(1080, 1080, 'Mountain weekend');
  b.frames = [
    { id: 's3', x: 290, y: 540, width: 500, height: 960, rotation: 0, photo: samplePhoto(1) },
    { id: 's4', x: 790, y: 540, width: 500, height: 960, rotation: 0, photo: samplePhoto(3) },
  ];
  const c = newProject(1080, 1920, 'Coffee mornings');
  c.background = '#141416';
  c.frames = [{ id: 's5', x: 540, y: 960, width: 900, height: 1125, rotation: 0, photo: samplePhoto(3) }];
  return [a, b, c].map((p) => ({ ...p, sample: true }));
}
