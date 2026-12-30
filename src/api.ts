// Talks to the server. Every failure becomes an ApiError with a sentence that can be shown as it is.
export class ApiError extends Error {
  status: number;
  constructor(m: string, status: number) {
    super(m);
    this.status = status;
  }
}
export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch('/api' + path, {
      method,
      keepalive: method !== 'GET' && JSON.stringify(body ?? {}).length < 60000,
      headers: method === 'GET' ? {} : { 'content-type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
  } catch {
    throw new ApiError('No connection to Leadyard. Check your internet and try again.', 0);
  }
  if (r.headers.get('content-type')?.includes('text/csv')) return (await r.blob()) as T;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(j.error || 'Something went wrong. Try again.', r.status);
  return j;
}
export function saveFile(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
