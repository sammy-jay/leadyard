// The public side: confirming an address, plans, the contact and removal forms, and what each address answers.
import { client, owner } from './api.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { all, clock, get, run } from '../server/db.ts';
import { env } from '../server/env.ts';
import { hmac } from '../server/crypto.ts';
import { dropUnconfirmed } from '../server/auth.ts';
import { renew } from '../server/billing.ts';
import { forget } from '../server/removed.ts';
import { workspace } from './world.ts';

const DAY = 864e5;
const mails = (to: string) => {
  const dir = path.join(process.env.DATA_DIR!, 'outbox');
  return fs
    .readdirSync(dir)
    .sort()
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
    .filter((t) => t.startsWith('To: ' + to));
};
const ws = (id: string) => get('SELECT * FROM workspaces WHERE id=?', id)!;
const AUTO = (k = 'email') => ({
  nodes: [
    { id: 'n1', k: 'tList', x: 0, y: 0, v: {} },
    { id: 'n2', k, x: 0, y: 120, v: k === 'call' ? { script: 'Hello' } : { sub: 'Hi', msg: 'Hello {first name}' } },
  ],
  edges: [{ a: 'n1', p: 0, b: 'n2' }],
});

test('a new account waits until the address is confirmed', async () => {
  const c = client(),
    me = { email: 'fresh@test.example', pass: 'password-1' },
    r = await c.post('/api/auth/signup', me);
  assert.equal(r.json.verify, me.email);
  assert.match(r.json.code, /^\d{6}$/);
  assert.equal((await c.get('/api/app/boot')).status, 401);
  assert.deepEqual((await c.get('/api/auth/me')).json, { in: false, verify: me.email });
  assert.equal((await c.post('/api/auth/verify', { code: r.json.code === '000000' ? '000001' : '000000' })).status, 400);
  const again = (await c.post('/api/auth/verify/again')).json.code;
  if (again !== r.json.code) assert.equal((await c.post('/api/auth/verify', { code: r.json.code })).status, 400, 'an old code');
  // Someone who only knows the address and the code, but is not signed in as that person, gets nothing.
  assert.equal((await client().post('/api/auth/verify', { code: again })).status, 401);
  const d = client(),
    login = (await d.post('/api/auth/login', me)).json;
  assert.equal(login.verify, me.email);
  assert.equal((await d.post('/api/auth/verify', { code: login.code })).status, 200);
  assert.equal((await d.get('/api/app/boot')).status, 200);
  assert.equal((await d.get('/api/auth/me')).json.in, true);
  await client().post('/api/auth/signup', { email: 'never@test.example', pass: 'password-1' });
  dropUnconfirmed(Date.now() + 1);
  assert.equal(get("SELECT 1 FROM users WHERE email='never@test.example'"), undefined);
  assert.ok(get("SELECT 1 FROM users WHERE email='fresh@test.example'"));
});

test('codes cannot be guessed', async () => {
  const c = client(),
    r = await c.post('/api/auth/signup', { email: 'guess@test.example', pass: 'password-1' });
  let last = 0;
  for (let i = 0; i < 12; i++)
    last = (await c.post('/api/auth/verify', { code: String((+r.json.code + 1 + i) % 1e6).padStart(6, '0') })).status;
  assert.equal(last, 429);
  assert.equal((await c.post('/api/auth/verify', { code: r.json.code })).status, 429);
});

test('each plan allows what the Pricing page says', async () => {
  const a = await owner('free');
  assert.equal(ws(a.ws).credits, 200);
  assert.ok((await a.post('/api/app/team', { email: 'second@test.example' })).status >= 400);
  assert.ok((await a.post('/api/app/keys')).status >= 400);
  const ids: string[] = [];
  await a.post('/api/app/conns/gm', { mode: 'test' });
  for (let i = 0; i < 3; i++) {
    const id = 'a_planauto' + i,
      r = await a.post('/api/app/autos', { id, name: 'A' + i, ...AUTO() });
    assert.equal(r.status, 200, r.text);
    ids.push(id);
  }
  const on = async (id: string) => (await a.post(`/api/app/autos/${id}/live`, { on: true })).status;
  assert.equal(await on(ids[0]), 200);
  assert.equal(await on(ids[1]), 200);
  assert.ok((await on(ids[2])) >= 400, 'Free runs two at a time');
  assert.equal((await a.post('/api/app/plan', { plan: 'growth' })).status, 200);
  assert.equal(ws(a.ws).credits, 2200);
  assert.equal(await on(ids[2]), 200);
  assert.equal((await a.post('/api/app/team', { email: 'second@test.example' })).status, 200);
  assert.ok((await a.post('/api/app/keys')).status >= 400, 'keys are for Agency');
  assert.equal((await a.post('/api/app/plan', { plan: 'agency' })).status, 200);
  const key = (await a.post('/api/app/keys')).json.key,
    call = async () => (await client().get('/v1/leads', { authorization: 'Bearer ' + key })).status;
  assert.equal(await call(), 200);
  run("UPDATE workspaces SET plan='growth' WHERE id=?", a.ws);
  assert.equal(await call(), 403);
});

test('a smaller plan waits for the billing date, and Free turns off what it does not cover', async () => {
  const a = await owner('free');
  await a.post('/api/app/conns/gm', { mode: 'test' });
  await a.post('/api/app/plan', { plan: 'growth' });
  for (let i = 0; i < 4; i++) {
    const id = 'a_waitauto' + i;
    await a.post('/api/app/autos', { id, name: 'A' + i, ...AUTO() });
    assert.equal((await a.post(`/api/app/autos/${id}/live`, { on: true })).status, 200);
  }
  const live = () => get('SELECT count(*) n FROM autos WHERE ws=? AND live=1', a.ws)!.n;
  assert.match((await a.post('/api/app/plan', { plan: 'free' })).json.say, /Your plan ends on \d+ \w+\./);
  await renew();
  assert.equal(ws(a.ws).plan, 'growth');
  assert.equal(live(), 4);
  assert.match((await a.post('/api/app/plan', { plan: 'growth' })).json.say, /You stay on Growth/);
  assert.equal(ws(a.ws).plan_next, null);
  await a.post('/api/app/plan', { plan: 'free' });
  run('UPDATE workspaces SET plan_until=? WHERE id=?', clock.now() - 1, a.ws);
  await renew();
  assert.equal(ws(a.ws).plan, 'free');
  assert.equal(ws(a.ws).credits, 2200, 'credits that are left stay');
  assert.equal(live(), 2);
});

test('plans are paid for, renewed once a month, and end after three failed tries', async () => {
  const a = await owner('free'),
    real = globalThis.fetch,
    paid = new Map<string, number>();
  let card = 'success',
    ref = '',
    charges = 0;
  env.paystackKey = 'sk';
  process.env.PLAN_PRICES = 'starter:9000,growth:29000,agency:120000';
  globalThis.fetch = (async (u: any, o: any) => {
    const s = String(u);
    if (s.endsWith('/initialize') || s.endsWith('/charge_authorization')) {
      const b = JSON.parse(o.body);
      ref = b.reference;
      paid.set(ref, b.amount);
      if (s.endsWith('/charge_authorization')) charges++;
      return Response.json({ status: true, data: { authorization_url: 'https://pay.example/x' } });
    }
    return Response.json({
      status: true,
      data: {
        status: card,
        amount: paid.get(s.split('/').pop()!),
        currency: 'NGN',
        authorization: { reusable: true, authorization_code: 'AUTH' },
        customer: { email: 'x@test.example' },
      },
    });
  }) as typeof fetch;
  try {
    assert.equal((await a.post('/api/app/plan', { plan: 'growth' })).json.url, 'https://pay.example/x');
    assert.equal(paid.get(ref), 2900000);
    assert.equal(ws(a.ws).plan, 'free', 'nothing changes before the money arrives');
    const b = JSON.stringify({ event: 'charge.success', data: { reference: ref } }),
      hook = () => client().post('/hooks/paystack', b, { 'x-paystack-signature': hmac('sha512', 'sk', b) });
    await Promise.all([hook(), hook()]);
    for (let i = 0; i < 100 && ws(a.ws).plan === 'free'; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal(ws(a.ws).plan, 'growth');
    assert.equal(ws(a.ws).credits, 2200);
    await renew();
    assert.equal(charges, 0);
    const due = () => run('UPDATE workspaces SET plan_until=? WHERE id=?', clock.now() - 1000, a.ws);
    due();
    await Promise.all([renew(), renew()]);
    await renew();
    assert.equal(charges, 1);
    assert.equal(ws(a.ws).credits, 4200);
    assert.ok(ws(a.ws).plan_until > clock.now() + 27 * DAY);
    card = 'failed';
    due();
    const start = clock.offset;
    for (let i = 0; i < 5; i++) {
      await renew();
      await renew();
      clock.offset += DAY;
    }
    clock.offset = start;
    assert.equal(charges, 5, 'the first try and three more');
    assert.equal(ws(a.ws).plan, 'free');
    assert.equal(ws(a.ws).credits, 4200);
    card = 'success';
    assert.equal((await a.post('/api/app/plan', { plan: 'starter' })).json.url, 'https://pay.example/x');
  } finally {
    globalThis.fetch = real;
    env.paystackKey = '';
    delete process.env.PLAN_PRICES;
  }
});

test('contact messages reach the support address', async () => {
  const c = client(),
    m = { name: 'Ada', email: 'ada@shop.example', topic: 'Plans and credits', text: 'Hello <b>there</b>' };
  env.supportEmail = 'desk@leadyard.example';
  assert.equal((await c.post('/api/contact', { ...m, text: ' ' })).status, 400);
  assert.equal((await c.post('/api/contact', { ...m, email: 'nope' })).status, 400);
  assert.equal((await c.post('/api/contact', m)).status, 200);
  assert.match(
    mails('desk@leadyard.example').pop()!,
    /Subject: Plans and credits, from Ada[\s\S]*Hello <b>there<\/b>[\s\S]*ada@shop/,
  );
  assert.equal(get('SELECT count(*) n FROM contacts')!.n, 1);
  for (let i = 0; i < 6; i++) await c.post('/api/contact', m);
  assert.equal((await c.post('/api/contact', m)).status, 429);
});

test('people can have their details deleted for good', async () => {
  env.supportEmail = 'desk@leadyard.example';
  const [p, q] = all(
      'SELECT * FROM prospects WHERE email IS NOT NULL AND phone IS NOT NULL AND ws IS NULL ORDER BY rowid LIMIT 2',
    ),
    a = await owner(),
    c = client(),
    say = { name: 'The owner', mine: true },
    link = (to: string, re: RegExp) => mails(to).pop()!.match(re)![1];
  await a.post('/api/app/leads', { ids: [p.id, q.id], list: 'L' });
  assert.equal((await c.post('/api/remove', { ...say, what: p.email, email: p.email, mine: false })).status, 400);
  assert.equal((await c.post('/api/remove', { ...say, what: 'Ada', email: p.email })).status, 400);
  // Their own address: one button and it is gone.
  assert.equal((await c.post('/api/remove', { ...say, what: p.email.toUpperCase(), email: p.email })).status, 200);
  const one = link(p.email, /(\/remove\/\S+)/);
  assert.equal((await c.get(one)).status, 200);
  assert.ok(get('SELECT 1 FROM prospects WHERE id=?', p.id), 'opening the link deletes nothing');
  assert.match((await c.post(one)).text, /deleted/);
  assert.equal(get('SELECT 1 FROM prospects WHERE id=?', p.id), undefined);
  assert.equal(get('SELECT 1 FROM leads WHERE prospect=?', p.id), undefined);
  assert.equal((await c.post(one)).status, 404, 'a link works once');
  // Someone else's phone number: a person has to look first.
  await c.post('/api/remove', { ...say, what: q.phone, email: 'stranger@gmail.com' });
  assert.match((await c.post(link('stranger@gmail.com', /(\/remove\/\S+)/))).text, /A person checks it/);
  assert.ok(get('SELECT 1 FROM prospects WHERE id=?', q.id));
  assert.match((await c.post(link('desk@leadyard.example', /(\/remove\/ok\/\S+)/))).text, /1 record deleted/);
  assert.equal(get('SELECT 1 FROM prospects WHERE id=?', q.id), undefined);
  assert.match(mails('stranger@gmail.com').pop()!, /We deleted/);
  // Neither can come back, and we did not keep the address itself.
  const key = (await a.post('/api/app/keys')).json.key,
    add = (d: object) => client().post('/v1/leads', d, { authorization: 'Bearer ' + key });
  assert.equal((await add({ name: 'Back again', email: p.email })).json.leads[0].removed, true);
  assert.equal((await add({ name: 'Back again', phone: q.phone })).json.leads[0].removed, true);
  assert.equal(get('SELECT 1 FROM prospects WHERE lower(email)=lower(?) OR phone=?', p.email, q.phone), undefined);
  assert.ok(!JSON.stringify(all('SELECT * FROM removed')).includes(p.email));
});

test('a deal keeps its value when the person behind it is deleted', async () => {
  const w = workspace(),
    id = all('SELECT id FROM prospects WHERE email IS NOT NULL AND ws IS NULL LIMIT 1')[0].id,
    p = get('SELECT * FROM prospects WHERE id=?', id)!;
  run("INSERT INTO deals(id,ws,name,prospect,stage,val,next,created) VALUES('dz',?,?,?,'New',500,'',1)", w, p.name, id);
  assert.equal(forget(p.email), 1);
  const d = get("SELECT * FROM deals WHERE id='dz'")!;
  assert.deepEqual([d.name, d.prospect, d.val], ['Removed at their request', null, 500]);
});
