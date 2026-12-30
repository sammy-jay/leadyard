// Everything must survive a restart, a crash and a MongoDB that goes away. Uses a real MongoDB on this computer.
import { launch } from './next.ts';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ChildProcess } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { MongoClient } from 'mongodb';
import { localMongo } from '../server/localdb.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leadyard-mongo-')),
  dbPort = 27131,
  kids = new Set<ChildProcess>();
let mongo = await localMongo(path.join(dir, 'mongo'), dbPort);
const client = await new MongoClient(mongo.uri).connect(),
  sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
after(async () => {
  kids.forEach((k) => k.kill());
  await client.close();
  await mongo.stop();
  await sleep(500);
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});
/** Starts the real server on one database and waits until it answers. */
async function server(port: number, name: string, data = path.join(dir, name)) {
  fs.mkdirSync(data, { recursive: true });
  const s = launch(port, {
    MONGODB_URI: `mongodb://127.0.0.1:${dbPort}/${name}?directConnection=true`,
    DATA_DIR: data,
    APP_SECRET: 'mongo-test',
    ADMIN_EMAILS: 'boss@shop.test',
  });
  kids.add(s.kid);
  s.kid.on('exit', () => kids.delete(s.kid));
  void s.ready(60000).catch(() => {});
  return s;
}
const until = async (what: string | (() => string), ok: () => unknown, ms = 60000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await ok()) return;
  throw new Error('Timed out: ' + (typeof what === 'string' ? what : what()));
};
const gone = (k: ChildProcess) => until('stop', () => k.exitCode !== null || k.signalCode !== null);
const http = async (url: string, method: string, body?: unknown, cookie = '') => {
  const r = await fetch(url, {
    method,
    headers: { cookie, origin: new URL(url).origin, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, cookie: r.headers.getSetCookie()[0]?.split(';')[0], json: await r.json().catch(() => null) };
};
const codeFor = (name: string) => {
  const box = path.join(dir, name, 'outbox');
  return fs.readFileSync(path.join(box, fs.readdirSync(box).sort().pop()!), 'utf8').match(/\b\d{6}\b/)![0];
};

test('accounts and leads survive a crash, and one server at a time holds the database', async () => {
  const a = await server(4151, 'one'),
    db = client.db('one');
  await until(
    () => 'start: ' + a.log,
    () => a.up,
  );
  const u = await http(a.url + '/api/auth/signup', 'POST', { email: 'real@shop.test', pass: 'password-1' });
  assert.equal(u.status, 200, JSON.stringify(u.json) + a.log);
  assert.equal((await http(a.url + '/api/auth/verify', 'POST', { code: codeFor('one') }, u.cookie)).status, 200);
  assert.equal((await http(a.url + '/api/app/settings', 'PUT', { cfg: { biz: 'Ada & Sons' } }, u.cookie)).status, 200);
  // It is in MongoDB before the answer arrives, as a normal document.
  const w = await db.collection<any>('workspaces').findOne({});
  assert.equal(w.settings.biz ?? w.settings.cfg.biz, 'Ada & Sons');
  assert.ok(w.created instanceof Date);
  assert.equal((await db.collection('users').findOne({ email: 'real@shop.test' }))!.verified, 1);
  assert.equal(await db.collection('prospects').countDocuments(), 0, 'no made-up leads');

  // Someone edits the database itself, for example on the Atlas website. The app follows without a restart.
  const boot0 = async () => (await http(a.url + '/api/app/boot', 'GET', undefined, u.cookie)).json,
    key = w.settings.biz === undefined ? 'settings.cfg.biz' : 'settings.biz';
  await db.collection<any>('workspaces').updateOne({ _id: w._id }, { $set: { [key]: 'Obi Foods', credits: 777 } });
  await until('the edit shows up', async () => /Obi Foods/.test(JSON.stringify(await boot0())));
  assert.equal((await boot0()).credits, 777);
  assert.deepEqual((await boot0()).server.db, { name: 'one', kind: 'your MongoDB', ok: true });
  // Changing something else afterwards keeps the edit, and many quick changes are never undone by their own echo.
  for (let i = 0; i < 12; i++) {
    await http(a.url + '/api/app/settings', 'PUT', { sell: 'offer ' + i }, u.cookie);
    assert.equal((await boot0()).sell, 'offer ' + i);
  }
  await sleep(700);
  assert.equal((await boot0()).sell, 'offer 11');
  assert.equal((await db.collection<any>('workspaces').findOne({})).credits, 777);
  assert.equal(
    (await http(a.url + '/api/app/import/check', 'POST', { lines: ['name,email', 'Tolu Ade,tolu@shop.test'] }, u.cookie)).status,
    200,
  );
  await db.collection<any>('tasks').insertOne({
    _id: 't_new',
    ws: w._id,
    kind: 'Call',
    who: 'Tolu',
    what: 'Call Tolu',
    text: '',
    due: new Date(),
    created: new Date(),
  });
  await db.collection<any>('workspaces').updateOne({ _id: w._id }, { $set: { [key]: 'Ada & Sons' } });
  await until('the new task shows up', async () => /Call Tolu/.test(JSON.stringify((await boot0()).tasks)));
  await db.collection<any>('tasks').deleteOne({ _id: 't_new' });
  await until('and is gone again', async () => !/Call Tolu/.test(JSON.stringify((await boot0()).tasks)));
  assert.ok(!/could not be used/.test(a.log), a.log);
  await until('the second edit shows up', async () => /Ada & Sons/.test(JSON.stringify(await boot0())));

  const b = await server(4152, 'one');
  await until(
    () => 'the second server waits: ' + b.log + ' / first: ' + a.log,
    () => /Another Leadyard server is using/.test(b.log),
  );
  assert.equal(b.up, false);
  a.kid.kill('SIGKILL');
  await until(
    () => 'the second server takes over: ' + b.log,
    () => b.up,
  );
  const boot = await http(b.url + '/api/app/boot', 'GET', undefined, u.cookie);
  assert.equal(boot.status, 200, 'still signed in');
  assert.match(JSON.stringify(boot.json), /Ada & Sons/);

  // Someone else takes the database: this server must not write over it.
  await db.collection<any>('server_lock').updateOne({ _id: 'server' }, { $set: { owner: 'somebody else' } });
  const before = await db.collection('users').countDocuments();
  void http(b.url + '/api/auth/signup', 'POST', { email: 'late@shop.test', pass: 'password-1' }).catch(() => {});
  await gone(b.kid);
  assert.equal(await db.collection('users').countDocuments(), before);
});

test('real accounts come over from the old database, and demo data does not', async () => {
  const data = path.join(dir, 'old');
  fs.mkdirSync(data);
  const old = new DatabaseSync(path.join(data, 'leadyard.db'));
  old.exec(`CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT, name TEXT, contact TEXT, pass TEXT, totp TEXT, two INTEGER, google TEXT, created INTEGER);
CREATE TABLE workspaces(id TEXT PRIMARY KEY, settings TEXT, credits INTEGER, max_credits INTEGER, pay_auth TEXT, form_key TEXT, created INTEGER);
CREATE TABLE members(id TEXT PRIMARY KEY, ws TEXT, user TEXT, email TEXT, name TEXT, role TEXT, cap TEXT, created INTEGER);
CREATE TABLE prospects(id TEXT PRIMARY KEY, ws TEXT, ty TEXT, name TEXT, email TEXT, data TEXT, source TEXT, ext TEXT, created INTEGER);
CREATE TABLE leads(ws TEXT, prospect TEXT, list TEXT, status TEXT, created INTEGER, touched INTEGER);
INSERT INTO users VALUES('u1','me@shop.test','Me','me@shop.test',NULL,NULL,0,NULL,1766000000000),('u2','adaeze@brightdesk.example','A','x',NULL,NULL,0,NULL,1);
INSERT INTO workspaces VALUES('w1','{"cfg":{"tz":"Lagos (UTC+1)"}}',150,200,NULL,'k1',1766000000000),('w2','{}',1,1,NULL,'k2',1);
INSERT INTO members VALUES('m1','w1','u1','me@shop.test','Me','Owner','No limit',1),('m2','w2','u2','a','A','Owner','No limit',1);
INSERT INTO prospects VALUES('p1','w1','biz','Real Cafe',NULL,'{"city":"Lagos"}','OpenStreetMap','o1',1),('s1',NULL,'biz','Made Up','a@b.example','{}','sample','s1',1);
INSERT INTO leads VALUES('w1','p1','Cafes','New',1,1),('w1','s1','Cafes','New',1,1),('w2','s1','X','New',1,1);`);
  old.close();
  const a = await server(4153, 'old', data),
    db = client.db('old');
  await until(
    () => 'start: ' + a.log,
    () => a.up,
  );
  const ids = async (c: string) => (await db.collection<any>(c).find().toArray()).map((x) => x._id).sort();
  assert.deepEqual(await ids('users'), ['u1']);
  assert.deepEqual(await ids('workspaces'), ['w1']);
  assert.deepEqual(await ids('prospects'), ['p1']);
  assert.deepEqual(await ids('leads'), ['w1|p1']);
  const w = await db.collection<any>('workspaces').findOne();
  assert.deepEqual([w.credits, w.plan, w.settings.cfg.tz], [150, 'free', 'Lagos (UTC+1)']);
  a.kid.kill('SIGKILL');
  await gone(a.kid);
});

test('while MongoDB is away nothing is accepted, and work goes on when it is back', async () => {
  const a = await server(4154, 'away');
  await until(
    () => 'start: ' + a.log,
    () => a.up,
  );
  await mongo.stop();
  await until('it notices', async () => (await fetch(a.url + '/healthz')).status === 503);
  const no = await http(a.url + '/api/contact', 'POST', {
    name: 'A',
    email: 'a@shop.test',
    topic: 'A demo for my team',
    text: 'Hi',
  });
  assert.equal(no.status, 503);
  assert.match(no.json.error, /cannot save right now/);
  mongo = await localMongo(path.join(dir, 'mongo'), dbPort);
  await until('it recovers', async () => (await fetch(a.url + '/healthz')).ok);
  const yes = await http(a.url + '/api/contact', 'POST', {
    name: 'A',
    email: 'a@shop.test',
    topic: 'A demo for my team',
    text: 'Hi',
  });
  assert.equal(yes.status, 200);
  assert.equal(await client.db('away').collection('contacts').countDocuments(), 1);
  a.kid.kill('SIGKILL');
  await gone(a.kid);
});

test('what an admin changes is still there after a crash', async () => {
  let a = await server(4155, 'admin');
  const db = client.db('admin'),
    join = async (email: string) => {
      const u = await http(a.url + '/api/auth/signup', 'POST', { email, pass: 'password-1' });
      assert.equal((await http(a.url + '/api/auth/verify', 'POST', { code: codeFor('admin') }, u.cookie)).status, 200);
      return u.cookie!;
    };
  await until(
    () => 'start: ' + a.log,
    () => a.up,
  );
  const shop = await join('shop@shop.test'),
    boss = await join('boss@shop.test'),
    ask = (u: string, body: unknown) => http(a.url + '/api/admin' + u, 'POST', body, boss);
  assert.equal((await ask('/confirm', { secret: 'password-1' })).status, 200);
  const ws = (await http(a.url + '/api/admin/customers?q=shop@shop', 'GET', undefined, boss)).json.rows[0].id;
  assert.equal((await ask(`/customers/${ws}/credits`, { n: 50, paid: 900, why: 'Cash' })).status, 200);
  assert.equal((await ask(`/customers/${ws}/pause`, { on: true })).status, 200);
  const w = await db.collection<any>('workspaces').findOne({ _id: ws });
  assert.ok(w.paused instanceof Date);
  const p = await db.collection<any>('payments').findOne({ ws });
  assert.deepEqual([p.amount, p.currency, p.status], [90000, 'NGN', 'paid']);
  a.kid.kill('SIGKILL');
  await gone(a.kid);
  a = await server(4156, 'admin');
  await until(
    () => 'start again: ' + a.log,
    () => a.up,
  );
  assert.equal((await http(a.url + '/api/app/boot', 'GET', undefined, shop)).status, 403, 'still paused');
  const log = await http(a.url + '/api/admin/log', 'GET', undefined, boss);
  assert.equal(log.status, 200, 'the admin is still confirmed');
  assert.ok(log.json.rows.some((x: any) => x.why === 'Cash'));
  a.kid.kill('SIGKILL');
  await gone(a.kid);
});
