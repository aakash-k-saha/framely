import type { Photo, Project } from '../../core';

/**
 * In the web preview designs are kept in the browser's local storage. Photos picked here are
 * data URIs and can be large; if the browser's quota runs out, saving stops quietly and the
 * designs stay in memory for this visit.
 */
const KEY = 'framely.designs.v1';

export async function loadDesigns(): Promise<Project[] | null> {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    const data = raw ? JSON.parse(raw) : null;
    return Array.isArray(data?.designs) ? (data.designs as Project[]) : null;
  } catch {
    return null;
  }
}

export async function saveDesigns(designs: Project[]): Promise<void> {
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, designs }));
  } catch {
    // Quota exceeded or storage blocked: keep working without saving.
  }
}

export async function keepPhoto(photo: Photo): Promise<Photo> {
  return photo;
}
