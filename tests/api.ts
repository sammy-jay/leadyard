import './setup.ts';
import { app } from '../server/app.ts';
import { samples } from '../server/samples.ts';
samples();
let n = 0,
  ips = 0;
/** A browser-like client: keeps its cookie and talks JSON. */
export function client() {
  let cookie = '';
  const from = { from: '10.0.0.' + ++ips };
  const go = async (method: string, path: string, data?: unknown, headers: Record<string, string> = {}) => {
    const r = await app.request(
      'http://localhost' + path,
      {
        method,
        headers: { host: 'localhost', cookie, ...(method === 'GET' ? {} : { 'content-type': 'application/json' }), ...headers },
        body: data === undefined ? undefined : typeof data === 'string' ? data : JSON.stringify(data),
      },
      from,
    );
    for (const c of r.headers.getSetCookie()) {
      const [k, v] = c.split(';')[0].split('=');
      if (k === 'ly') cookie = v ? `ly=${v}` : '';
    }
    const text = await r.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: r.status, text, json, headers: r.headers };
  };
  return {
    raw: (p: string) => app.request('http://localhost' + p, { headers: { host: 'localhost', cookie } }, from),
    get: (p: string, h?: Record<string, string>) => go('GET', p, undefined, h),
    post: (p: string, d: unknown = {}, h?: Record<string, string>) => go('POST', p, d, h),
    put: (p: string, d: unknown) => go('PUT', p, d),
    patch: (p: string, d: unknown) => go('PATCH', p, d),
    del: (p: string, d?: unknown) => go('DELETE', p, d),
  };
}
/** A new customer with a confirmed address. They are on the largest plan unless the test is about plans. */
export async function owner(plan = 'agency', email = `api${++n}@test.example`) {
  const c = client(),
    r = await c.post('/api/auth/signup', { email, pass: 'password-1' });
  if (r.status !== 200) throw new Error(r.text);
  await c.post('/api/auth/verify', { code: r.json.code });
  const { get, run } = await import('../server/db.ts');
  const ws = get('SELECT m.ws FROM members m JOIN users u ON u.id=m.user WHERE u.email=?', email)!.ws as string;
  if (plan !== 'free') run('UPDATE workspaces SET plan=?,plan_until=? WHERE id=?', plan, Date.now() + 3650 * 864e5, ws);
  return Object.assign(c, { email, ws });
}
