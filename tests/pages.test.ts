// What Next.js serves: every address, its title and status, the security headers, and the API behind it.
import { launch } from './next.ts';
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leadyard-pages-')),
  s = launch(4135, {
    MONGODB_URI: 'off',
    DATA_DIR: dir,
    COMPANY_NAME: 'Obi & Sons',
    PLAN_PRICES: 'starter:9000',
    META_APP_SECRET: 'meta',
    WEBHOOK_VERIFY_TOKEN: 'hello',
  }),
  { url } = s;
before(() => s.ready());
after(async () => {
  await s.stop();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});
const page = async (p: string) => {
  const r = await fetch(url + p, { redirect: 'manual' }),
    html = await r.text();
  return {
    status: r.status,
    headers: r.headers,
    html,
    title: html.match(/<title>([^<]*)/)?.[1],
    noindex: /<meta name="robots" content="noindex/.test(html),
    text: html
      .replace(/<script[\s\S]*?<\/script>/g, '')
      .replace(/<!--.*?-->/g, '')
      .replace(/<[^>]+>/g, ' '),
  };
};

test('public pages arrive with their words, title and description already in them', async () => {
  const want: [string, string, RegExp][] = [
    ['/', 'Leadyard, find customers and win them', /writes to them and books the call/],
    ['/how-it-works', 'How Leadyard works', /Golden Kitchen/],
    ['/pricing', 'Leadyard pricing', /₦9,000/],
    ['/contact', 'Contact Leadyard', /Talk to a person/],
    ['/remove-me', 'Remove my details from Leadyard', /Take me off Leadyard/],
    ['/privacy', 'Leadyard privacy', /Obi &amp; Sons/],
    ['/terms', 'Leadyard terms', /Using Leadyard/],
  ];
  await Promise.all(
    want.map(async ([p, title, words]) => {
      const r = await page(p);
      assert.equal(r.status, 200, p);
      assert.equal(r.title, title);
      assert.match(r.text, words, p);
      assert.match(r.html, /<meta name="description" content="\w/, p);
      assert.ok(r.html.includes(`<link rel="canonical" href="${url}${p === '/' ? '' : p}`), p);
      assert.equal(r.noindex, false, p);
    }),
  );
});

test('app screens have titles and stay out of search engines, and unknown addresses are 404', async () => {
  await Promise.all([
    ...['/login', '/signup', '/reset', '/reset/abc', '/invite/abc', '/verify', '/home', '/automations/a_1', '/settings/team'].map(
      async (p) => {
        const r = await page(p);
        assert.deepEqual([r.status, r.noindex], [200, true], p);
        assert.ok(r.title && r.title !== 'Page not found', p);
      },
    ),
    ...['/nope', '/pricing/x', '/wp-admin', '/home/x', '/settings/a/b'].map(async (p) => {
      const r = await page(p);
      assert.deepEqual([r.status, r.title], [404, 'Page not found'], p);
      assert.match(r.text, /This one got away/);
    }),
  ]);
});

test('pages allow only their own scripts, and nobody can put them in a frame', async () => {
  const [a, b] = await Promise.all([page('/'), page('/')]),
    nonce = (r: typeof a) => r.headers.get('content-security-policy')!.match(/'nonce-([^']+)'/)![1];
  assert.notEqual(nonce(a), nonce(b));
  assert.doesNotMatch(a.headers.get('content-security-policy')!, /unsafe-eval|script-src[^;]*unsafe-inline/);
  for (const t of a.html.match(/<script[^>]*>/g)!) assert.ok(t.includes(`nonce="${nonce(a)}"`), t);
  assert.equal(a.headers.get('x-frame-options'), 'DENY');
  assert.equal(a.headers.get('x-powered-by'), null);
});

const post = (p: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(url + p, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: url, ...headers },
    body: JSON.stringify(body),
  });

test('the API answers behind Next.js: cookies, live updates, downloads, webhooks and unknown addresses', async () => {
  const r = await post('/api/auth/signup', { email: 'ada@shop.test', pass: 'password-1' }),
    cookie = r.headers.getSetCookie()[0].split(';')[0],
    { code } = (await r.json()) as { code: string };
  assert.match(code, /^\d{6}$/, 'on your own computer, without email, the code is on the screen');
  assert.equal((await post('/api/auth/verify', { code }, { cookie })).status, 200);
  const boot = await fetch(url + '/api/app/boot', { headers: { cookie } });
  assert.equal(boot.status, 200);
  assert.equal((await fetch(url + '/api/app/boot')).status, 401);
  assert.equal((await post('/api/app/leads', {}, { cookie, origin: 'https://evil.example' })).status, 403);
  assert.equal((await fetch(url + '/api/nope')).status, 404);
  assert.equal((await fetch(url + '/v1/leads')).status, 401);
  // Live updates arrive at once, not when a buffer is full.
  const stop = new AbortController(),
    live = await fetch(url + '/api/app/events', { headers: { cookie, 'accept-encoding': 'gzip' }, signal: stop.signal }),
    reader = live.body!.pipeThrough(new TextDecoderStream()).getReader();
  assert.equal((await reader.read()).value, 'data: {}\n\n');
  const next = reader.read(),
    t = Date.now();
  await fetch(url + '/api/app/settings', {
    method: 'PUT',
    headers: { cookie, origin: url, 'content-type': 'application/json' },
    body: JSON.stringify({ cfg: { biz: 'Ada Foods' } }),
  });
  assert.match((await next).value!, /settings/);
  assert.ok(Date.now() - t < 1500);
  stop.abort();
  assert.equal(
    await (await fetch(url + '/hooks/whatsapp?hub.mode=subscribe&hub.verify_token=hello&hub.challenge=42')).text(),
    '42',
  );
  assert.equal((await post('/hooks/whatsapp', { entry: [] }, { 'x-hub-signature-256': 'sha256=00' })).status, 401);
  const demo = (await (await fetch(url + '/api/demo')).json()) as { catalog: { ppl: unknown[] } };
  assert.ok(demo.catalog.ppl.length > 10);
});

test('a request without a length is read like any other', async () => {
  const send = (at: string, method: string, body?: string) =>
    new Promise<number>((ok, no) => {
      const r = http.request(
        url + at,
        { method, agent: false, headers: { 'content-type': 'application/json', origin: url, 'transfer-encoding': 'chunked' } },
        (x) => x.resume().on('end', () => ok(x.statusCode!)),
      );
      r.on('error', no).end(body);
    });
  assert.equal(await send('/api/auth/login', 'POST', JSON.stringify({ email: 'nobody@one.example', pass: 'password-1' })), 401);
  assert.equal(await send('/hooks/paystack', 'POST', '{}'), 401);
  assert.equal(await send('/api/auth/login', 'POST', JSON.stringify({ email: 'x'.repeat(5 * 2 ** 20) })), 413);
  assert.equal((await fetch(url + '/f/x', { method: 'OPTIONS' })).status, 204);
});

test('nobody gets around the limits by lying about their address', async () => {
  const go = (i: number) =>
    new Promise<number>((ok) => {
      const q = http.request(
        url + '/api/auth/login',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-forwarded-for': '9.9.9.' + i,
            'x-leadyard-from': '9.9.9.' + i,
            'x-real-ip': '9.9.9.' + i,
          },
        },
        (r) => (r.resume(), ok(r.statusCode!)),
      );
      q.end(JSON.stringify({ email: `no${i}@shop.test`, pass: 'password-1' }));
    });
  const got: number[] = [];
  for (let i = 0; i < 60 && !got.includes(429); i++) got.push(await go(i));
  assert.ok(got.includes(429), got.join());
});
