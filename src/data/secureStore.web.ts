/**
 * The web build is only the design preview (PRD 4: web is not a product). It keeps the same
 * values for the tab's life in sessionStorage, which the browser clears when the tab closes.
 */
const store = () => (typeof sessionStorage === 'undefined' ? null : sessionStorage);

export const secureGet = async (key: string) => store()?.getItem(key) ?? null;
export const secureSet = async (key: string, value: string) => { store()?.setItem(key, value); };
export const secureDelete = async (key: string) => { store()?.removeItem(key); };
