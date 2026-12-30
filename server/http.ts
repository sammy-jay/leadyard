import dns from 'node:dns/promises';
import net from 'node:net';
import { env } from './env.ts';
import { away } from './turns.ts';

const isPrivate = (ip: string): boolean => {
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    return l.startsWith('::ffff:')
      ? isPrivate(l.slice(7))
      : l === '::1' || l === '::' || /^(fc|fd|fe[89ab]|ff)/.test(l) || l.startsWith('64:ff9b');
  }
  const [a, b, c] = ip.split('.').map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b < 128) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b < 32) ||
    (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)))) ||
    (a === 198 && (b === 18 || b === 19))
  );
};
/** Refuses addresses inside our own network, so a pasted URL cannot be used to reach internal services. */
async function guard(u: URL) {
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only web addresses work here');
  if (env.allowPrivateUrls) return;
  const host = u.hostname.replace(/^\[|\]$/g, ''),
    ips = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map((x) => x.address);
  if (!ips.length || ips.some(isPrivate)) throw new Error('That address is not public');
}
/** fetch for addresses that users typed or that we found online: public hosts only, size and time limited. */
export const safeFetch = (url: string, o: Ask = {}) => away(() => publicFetch(url, o));
type Ask = RequestInit & { ms?: number; max?: number };
async function publicFetch(url: string, o: Ask): Promise<{ status: number; url: string; text: string }> {
  let u = new URL(url);
  const signal = AbortSignal.timeout(o.ms || 12000);
  for (let i = 0; i < 5; i++) {
    await guard(u);
    const r = await fetch(u, {
      ...o,
      redirect: 'manual',
      signal,
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; Leadyard/1.0)', ...(o.headers || {}) },
    });
    const to = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && to && (o.method || 'GET') === 'GET') {
      u = new URL(to, u);
      continue;
    }
    const max = o.max || 1_500_000,
      parts: Uint8Array[] = [];
    let n = 0;
    if (r.body)
      for await (const c of r.body as unknown as AsyncIterable<Uint8Array>) {
        parts.push(c);
        if ((n += c.length) > max) break;
      }
    return { status: r.status, url: u.href, text: Buffer.concat(parts).toString('utf8') };
  }
  throw new Error('Too many redirects');
}
/** fetch for provider APIs: JSON in, JSON out, and a readable error when it fails. */
export const api = <T = any>(url: string, o: Call = {}) => away(() => ask<T>(url, o));
type Call = { method?: string; headers?: Record<string, string>; body?: unknown; form?: Record<string, string>; ms?: number };
async function ask<T>(url: string, o: Call): Promise<T> {
  const r = await fetch(url, {
    method: o.method || (o.body || o.form ? 'POST' : 'GET'),
    signal: AbortSignal.timeout(o.ms || 20000),
    headers: {
      accept: 'application/json',
      'user-agent': 'Leadyard/1.0',
      ...(o.body ? { 'content-type': 'application/json' } : {}),
      ...o.headers,
    },
    body: o.form ? new URLSearchParams(o.form) : o.body ? JSON.stringify(o.body) : undefined,
  });
  const t = await r.text();
  let j: any = null;
  try {
    j = t ? JSON.parse(t) : null;
  } catch {
    /* not JSON */
  }
  if (!r.ok)
    throw new Error(
      `${new URL(url).hostname} answered ${r.status}: ${String(j?.error?.message || j?.error_description || j?.message || j?.error || t).slice(0, 200)}`,
    );
  return j as T;
}
/** The same rule for mail servers that people type in. */
export const publicHost = (host: string) => away(() => guard(new URL('https://' + host)));
