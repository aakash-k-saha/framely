/** The web preview kept designs and settings in local storage before accounts; nothing reads them now. */
export function removeOldFiles(): void {
  try {
    for (const k of ['framely.designs.v1', 'framely.prefs.v1']) localStorage.removeItem(k);
  } catch {
    /* storage unavailable: nothing to remove */
  }
}
