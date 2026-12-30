// Vercel runs as many servers as it likes on one database. Two of them must never undo or repeat each other's work.
import { launch } from './next.ts';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { MongoClient } from 'mongodb';
import { localMongo } from '../server/localdb.ts';
import { graph } from '../shared/blocks.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leadyard-shared-')),
  port = 27133,
  mongo = await localMongo(path.join(dir, 'mongo'), port),
  client = await new MongoClient(mongo.uri).connect(),
  db = client.db('shared'),
  sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)),
  uri = `mongodb://127.0.0.1:${port}/shared?directConnection=true`;
// How an older version left its database: a lock without a number, held by a server that is long gone.
await db
  .collection<any>('server_lock')
  .insertOne({ _id: 'server', owner: 'old', host: 'elsewhere', pid: 1, beat: new Date(Date.now() - 6e4) });
/** Somebody else's server that takes its time. It counts what arrives. */
const got: string[] = [],
  slow = createServer((q, r) => {
    let t = '';
    q.on('data', (d) => (t += d)).on('end', () => {
      got.push(t);
      setTimeout(() => r.end('{}'), 250);
    });
  }).listen(4164, '127.0.0.1');
const vercel = (p: number, more: Record<string, string> = {}) =>
  launch(p, {
    VERCEL: '1',
    VERCEL_ENV: 'production',
    MONGODB_URI: uri,
    APP_SECRET: 'shared-test',
    ALLOW_PRIVATE_URLS: 'on',
    APP_URL: 'http://localhost:4161',
    ...more,
  });
const A = vercel(4161),
  B = vercel(4162),
  kids = [A, B];
after(async () => {
  for (const k of kids) await k.stop();
  slow.close();
  await client.close();
  await mongo.stop();
  await sleep(500);
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});
let cookie = '',
  key = '';
const go = async (s: { url: string }, method: string, at: string, body?: unknown, head: Record<string, string> = {}) => {
  const r = await fetch(s.url + at, {
      method,
      headers: { cookie, 'content-type': 'application/json', ...head },
      body: body ? JSON.stringify(body) : undefined,
    }),
    text = await r.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: r.status, set: r.headers.getSetCookie()[0]?.split(';')[0], text, json };
};
const ok = async (...a: Parameters<typeof go>) => {
  const r = await go(...a);
  assert.ok(r.status < 300, a[1] + ' ' + a[2] + ' ' + r.status + ' ' + r.text.slice(0, 300) + A.log + B.log);
  return r;
};
const logs = () => A.log + B.log;

test('what one server changes, the other one knows at once', async () => {
  await Promise.all([A.ready(), B.ready()]);
  const u = await ok(A, 'POST', '/api/auth/signup', { email: 'two@shop.test', pass: 'password-1' });
  cookie = u.set!;
  await ok(B, 'POST', '/api/auth/verify', { code: u.json.code });
  for (let i = 0; i < 10; i++) {
    const [x, y] = i % 2 ? [A, B] : [B, A];
    await ok(x, 'PUT', '/api/app/settings', { sell: 'offer ' + i });
    assert.equal((await ok(y, 'GET', '/api/app/boot')).json.sell, 'offer ' + i);
  }
  // Written in MongoDB by hand: a number nobody explained makes every server read everything again.
  await db.collection<any>('workspaces').updateOne({}, { $set: { plan: 'agency', plan_until: new Date(Date.now() + 9e9) } });
  await db.collection<any>('server_lock').updateOne({ _id: 'server' }, { $inc: { n: 1 } });
  key = (await ok(B, 'POST', '/api/app/keys', { name: 'test' })).json.key;
  assert.ok(key);
});

test('changes at the same moment are all kept', async () => {
  const N = 40,
    before = (await db.collection<any>('workspaces').findOne({}))!;
  await Promise.all([
    ...Array.from({ length: N }, (_, i) =>
      ok(i % 2 ? A : B, 'POST', '/api/app/deals', { name: 'Deal ' + i, next: 'Call', val: 100 }),
    ),
    // Both change the same record, a different part of it each time.
    ok(A, 'PUT', '/api/app/settings', { ideal: 'cafes' }),
    ok(B, 'PUT', '/api/app/settings', { sell: 'menus' }),
    ok(A, 'PUT', '/api/app/settings', { cfg: { biz: 'Ada & Sons' } }),
    ok(B, 'PUT', '/api/app/settings', { cfg: { sign: 'Ada' } }),
  ]);
  for (const s of [A, B]) {
    const b = (await ok(s, 'GET', '/api/app/boot')).json;
    assert.equal(b.deals.length, N);
    assert.deepEqual([b.ideal, b.sell, b.cfg.biz, b.cfg.sign], ['cafes', 'menus', 'Ada & Sons', 'Ada']);
  }
  assert.equal(await db.collection('deals').countDocuments(), N);
  assert.equal((await db.collection<any>('workspaces').findOne({}))!.credits, before.credits);
});

test('an automation does everything once, also when both servers are asked to work', async () => {
  const id = 'a_sharedshared',
    g = graph([
      ['tList', {}],
      ['hook', { msg: 'http://127.0.0.1:4164/' }],
      ['task', { msg: 'Call {name}' }],
    ]);
  await ok(A, 'POST', '/api/app/autos', { id, name: 'Shared', ...g });
  await ok(B, 'POST', `/api/app/autos/${id}/live`, { on: true });
  const N = 30,
    auth = { authorization: 'Bearer ' + key };
  await Promise.all(
    Array.from({ length: N }, (_, i) =>
      ok(i % 2 ? A : B, 'POST', '/v1/leads', [{ name: 'Lead ' + i, email: `lead${i}@shop.test` }], auth),
    ),
  );
  assert.equal(await db.collection('leads').countDocuments(), N);
  const end = Date.now() + 45000;
  while (Date.now() < end && (await db.collection('tasks').countDocuments()) < N) {
    await Promise.all([ok(A, 'GET', '/api/cron'), ok(B, 'GET', '/api/cron')]);
    await sleep(300);
  }
  await sleep(1500);
  assert.equal(await db.collection('tasks').countDocuments(), N, logs());
  assert.equal(got.length, N);
  assert.equal(new Set(got).size, N);
});

test('an answer comes only after everything in it is saved, also when websites are still being checked', async () => {
  const r = await ok(A, 'POST', '/api/app/scan', { urls: 'localhost.test 127.0.0.1' });
  assert.ok(await db.collection<any>('finds').findOne({ _id: r.json.id }), JSON.stringify(r.json).slice(0, 200));
});

test('open screens hear what happened on another server', async () => {
  const hear = async (s: { url: string }, last?: string) => {
      const t = (await ok(s, 'GET', '/api/app/events', undefined, last ? { 'last-event-id': last } : {})).text;
      return { id: /^id: (\d+)$/m.exec(t)![1], news: [...t.matchAll(/^data: (.*)$/gm)].map((m) => JSON.parse(m[1])), t };
    },
    first = await hear(A);
  assert.match(first.t, /^retry: 5000$/m);
  assert.deepEqual(first.news, [{ polls: true }]);
  await ok(B, 'POST', '/api/app/deals', { name: 'Heard', next: 'Call' });
  const then = await hear(A, first.id);
  assert.ok(
    then.news.some((n) => n.slices.includes('deals')),
    then.t,
  );
  assert.deepEqual(
    (await hear(A, then.id)).news.filter((n) => n.slices?.includes('deals')),
    [],
  );
  // Away for longer than anybody remembers: load everything.
  assert.ok((await hear(B, '1')).news.at(-1).slices.includes('catalog'));
});

test('a server that dies does not block the other one, and too many tries are counted together', async () => {
  // It dies in the middle of its turn.
  await A.stop();
  await db.collection<any>('server_lock').updateOne({ _id: 'server' }, [{ $set: { owner: 'dead', turns: true, beat: '$$NOW' } }]);
  const t = Date.now();
  await ok(B, 'POST', '/api/app/deals', { name: 'After', next: 'Call' });
  assert.ok(Date.now() - t < 19000);
  // A new one starts with everything there. One that is always on joins in instead of locking the others out.
  const C = vercel(4163, { VERCEL: '', VERCEL_ENV: '', DATA_DIR: path.join(dir, 'c') });
  kids.push(C);
  await C.ready();
  assert.match(C.log, /shared with other servers/);
  assert.equal((await ok(C, 'GET', '/api/app/boot')).json.deals.length, 42);
  const tries = await Promise.all(
    Array.from({ length: 16 }, (_, i) =>
      go(i % 2 ? B : C, 'POST', '/api/auth/login', { email: 'two@shop.test', pass: 'wrong-' + i }),
    ),
  );
  assert.equal(tries.filter((r) => r.status === 401).length, 10);
  assert.equal(tries.filter((r) => r.status === 429).length, 6);
  assert.ok(!/could not be saved|Background job:/.test(logs()), logs());
});

test('when a setting is missing it says which one', async () => {
  const D = vercel(4165, { MONGODB_URI: '' });
  kids.push(D);
  let r: Awaited<ReturnType<typeof go>> | null = null;
  for (let i = 0; i < 100 && !r; i++) r = await go(D, 'GET', '/healthz').catch(() => sleep(100).then(() => null));
  assert.equal(r!.status, 503);
  assert.match(r!.json.error, /^Set MONGODB_URI in the Vercel project/);
  assert.equal((await fetch(D.url + '/')).status, 200);
});
