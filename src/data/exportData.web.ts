import { API_URL, authorizedHeaders } from './client';
import { ApiError } from './errors';

/** Web preview: the zip downloads through the browser. */
export async function downloadMyData(): Promise<void> {
  const res = await fetch(`${API_URL}/me/export`, { headers: await authorizedHeaders() }).catch(() => null);
  if (!res?.ok) throw ApiError.local('NETWORK_OFFLINE');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await res.blob());
  a.download = `framely-export-${new Date().toISOString().slice(0, 10)}.zip`;
  a.click();
}
