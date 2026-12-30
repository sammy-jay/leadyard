// The admin pages: who gets in, what they can do, and that it really takes effect for the customer.
import { client, owner } from './api.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { all, clock, get, insert, run } from '../server/db.ts';
import { env } from '../server/env.ts';
import { seal, totp } from '../server/crypto.ts';
import { issue } from '../server/auth.ts';
import { advance, enroll, auto, tick } from '../server/engine.ts';
import { renew } from '../server/billing.ts';
import { send } from '../server/channels.ts';
import { receive } from '../server/inbound.ts';
import { saveLeads, spend } from '../server/workspace.ts';

const mails = (to: string) => {
  const dir = path.join(process.env.DATA_DIR!, 'outbox');
  return fs
    .readdirSync(dir)
    .sort()
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
    .filter((t) => t.startsWith('To: ' + to + '\n'));
};
const boss = await owner('free', 'boss@test.example');
const A = '/api/admin',
  to = (ws: string, what: string) => `${A}/customers/${ws}/${what}`,
  credits = (ws: string) => get('SELECT credits FROM workspaces WHERE id=?', ws)!.credits as number,
  plan = (ws: string) => get('SELECT plan,plan_until,plan_next FROM workspaces WHERE id=?', ws)!,
  uid = (email: string) => get('SELECT id FROM users WHERE email=?', email)!.id as string,
  last = () => get('SELECT * FROM admin_log ORDER BY id DESC LIMIT 1')!;
await boss.post(A + '/confirm', { secret: 'password-1' });

test('only an admin who proved who they are gets in', async () => {
  const a = await owner(),
    doors: [string, string][] = [
      ['GET', '/overview'],
      ['GET', '/customers'],
      ['GET', '/customers.csv'],
      ['GET', '/customers/' + a.ws],
      ['GET', '/people'],
      ['GET', '/payments'],
      ['GET', '/payments.csv'],
      ['GET', '/credits'],
      ['GET', '/keys'],
      ['GET', '/messages'],
      ['GET', '/system'],
      ['GET', '/log'],
      ['POST', `/customers/${a.ws}/credits`],
      ['POST', `/customers/${a.ws}/plan`],
      ['POST', `/customers/${a.ws}/pause`],
      ['POST', `/customers/${a.ws}/delete`],
      ['POST', `/people/${uid(a.email)}/confirm`],
      ['POST', `/people/${uid(a.email)}/delete`],
      ['POST', '/payments/x/check'],
      ['POST', '/payments/x/refunded'],
      ['POST', '/system/mail'],
      ['DELETE', '/keys/x'],
    ],
    knock = (c: ReturnType<typeof client>, [m, p]: [string, string]) =>
      m === 'GET' ? c.get(A + p) : m === 'POST' ? c.post(A + p, { n: 5, on: true }) : c.del(A + p);
  assert.equal((await client().get(A + '/me')).json.state, 'login');
  assert.equal((await a.get(A + '/me')).status, 404, 'a customer is not told that this page exists');
  assert.equal((await a.post(A + '/confirm', { secret: 'password-1' })).status, 404);
  const b = await owner('free', 'second@test.example');
  assert.equal((await b.get(A + '/me')).json.state, 'confirm');
  for (const d of doors) {
    assert.equal((await knock(client(), d)).status, 401, 'nobody: ' + d);
    assert.equal((await knock(a, d)).status, 404, 'a customer: ' + d);
    assert.equal((await knock(b, d)).status, 401, 'an admin who has not confirmed: ' + d);
  }
  assert.equal(credits(a.ws), 200);
  assert.equal((await b.post(A + '/confirm', { secret: 'wrong' })).status, 400);
  assert.equal((await b.post(A + '/confirm', { secret: 'password-1' })).status, 200);
  assert.equal((await b.get(A + '/me')).json.state, 'in');
  for (const d of doors) assert.notEqual((await knock(b, ['GET', '/overview'])).status, 404, 'open: ' + d);
  // It closes again by itself.
  run('UPDATE sessions SET admin=? WHERE user=?', Date.now() - 13 * 36e5, uid(b.email));
  assert.equal((await b.get(A + '/overview')).status, 401);
  // With two-step sign-in, the password is not enough.
  run('UPDATE users SET two=1, totp=? WHERE id=?', seal('JBSWY3DPEHPK3PXP'), uid(b.email));
  assert.equal((await b.get(A + '/me')).json.how, 'code');
  assert.equal((await b.post(A + '/confirm', { secret: 'password-1' })).status, 400);
  assert.equal((await b.post(A + '/confirm', { secret: totp('JBSWY3DPEHPK3PXP') })).status, 200);
  // Other websites cannot use an admin's browser.
  assert.equal((await boss.post(to(a.ws, 'credits'), { n: 5 }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await boss.post(to(a.ws, 'credits'), '{"n":5}', { 'content-type': 'text/plain' })).status, 400);
  assert.equal(credits(a.ws), 200);
  assert.equal((await boss.get('/api/app/boot')).json.user.admin, true);
  assert.equal((await a.get('/api/app/boot')).json.user.admin, false);
});
test('nobody can become an admin through an invitation, an unconfirmed address or a link', async () => {
  const a = await owner();
  env.admins.add('later@test.example');
  const r = await a.post('/api/app/team', { email: 'later@test.example' });
  assert.equal(r.status, 200);
  assert.equal(r.json.link, null, 'the link would make them the admin');
  const c = client();
  await c.post('/api/auth/signup', { email: 'later@test.example', pass: 'password-1' });
  assert.equal((await c.get(A + '/me')).json.state, 'login');
  assert.equal((await c.post(A + '/confirm', { secret: 'password-1' })).status, 401);
  env.admins.delete('later@test.example');
});
test('a server without admins explains itself, but only on your own computer', async () => {
  const keep = [...env.admins];
  env.admins.clear();
  try {
    assert.equal((await boss.get(A + '/me')).json.state, 'setup');
    assert.equal((await boss.get(A + '/overview')).status, 404);
    env.here = false;
    assert.equal((await boss.get(A + '/me')).status, 404);
  } finally {
    env.here = true;
    keep.forEach((x) => env.admins.add(x));
  }
});
test('credits are added and taken away, with a trace and an email', async () => {
  const a = await owner('free');
  let r = await boss.post(to(a.ws, 'credits'), { n: '500', paid: '7500', why: 'Bank transfer', tell: true });
  assert.equal(r.status, 200, r.text);
  assert.equal(credits(a.ws), 700);
  assert.deepEqual(
    [last().what, last().n, last().why, last().email],
    ['Added credits', 500, 'Bank transfer', 'boss@test.example'],
  );
  assert.match(last().detail, /200 before, 700 after.*7,500/);
  const p = get('SELECT * FROM payments WHERE ws=?', a.ws)!;
  assert.deepEqual([p.status, p.amount, p.n, p.currency], ['paid', 750000, 500, 'NGN']);
  assert.match(mails(a.email).at(-1)!, /500 credits added[\s\S]*You have 700 credits now/);
  assert.ok(!/Bank transfer/.test(mails(a.email).at(-1)!), 'the reason stays private');
  const before = mails(a.email).length;
  r = await boss.post(to(a.ws, 'credits'), { n: -100, tell: false });
  assert.equal(r.status, 200, r.text);
  assert.equal(credits(a.ws), 600);
  assert.equal(mails(a.email).length, before);
  for (const n of [-601, 0, 1.5, 'x', 1e9]) assert.equal((await boss.post(to(a.ws, 'credits'), { n })).status, 400, String(n));
  assert.equal(credits(a.ws), 600);
  assert.equal((await boss.post(to('ws_nobody', 'credits'), { n: 5 })).status, 404);
  // The payment can be marked as refunded, once, and takes the credits back when asked.
  r = await boss.post(`${A}/payments/${p.ref}/refunded`, { take: true });
  assert.equal(r.status, 200, r.text);
  assert.equal(credits(a.ws), 100);
  assert.equal((await boss.post(`${A}/payments/${p.ref}/refunded`, { take: true })).status, 400);
  assert.equal(credits(a.ws), 100);
});
test('a plan given by hand has its rights, ends by itself and charges nobody', async () => {
  const a = await owner('free');
  assert.equal((await a.post('/api/app/keys')).status, 403);
  const r = await boss.post(to(a.ws, 'plan'), { plan: 'agency', months: 2, credits: true, tell: true });
  assert.equal(r.status, 200, r.text);
  assert.equal((await a.post('/api/app/keys')).status, 200);
  assert.equal(credits(a.ws), 10200);
  const w = plan(a.ws),
    days = (w.plan_until - clock.now()) / 864e5;
  assert.ok(days > 58 && days < 63, String(days));
  assert.equal(w.plan_next, 'free');
  assert.match(mails(a.email).at(-1)!, /Agency plan now[\s\S]*It runs until/);
  const row = (await boss.get(A + '/customers?state=gift&q=' + a.email)).json.rows;
  assert.deepEqual([row.length, row[0].pays], [1, false]);
  assert.equal((await boss.get(A + '/customers?state=paying&q=' + a.email)).json.total, 0);
  // Longer, and paid for: it is added to the time that is left.
  await boss.post(to(a.ws, 'plan'), { plan: 'agency', months: 1, credits: false, paid: 120000 });
  assert.equal(credits(a.ws), 10200);
  assert.ok(plan(a.ws).plan_until > w.plan_until + 27 * 864e5);
  assert.equal((await boss.get(A + '/customers?state=paying&q=' + a.email)).json.total, 1);
  assert.equal((await boss.post(to(a.ws, 'plan'), { plan: 'growth', renew: true })).status, 400, 'no card to charge');
  clock.offset = 100 * 864e5;
  try {
    await renew();
    assert.equal(plan(a.ws).plan, 'free');
    assert.equal(credits(a.ws), 10200, 'credits stay');
  } finally {
    clock.offset = 0;
  }
  assert.equal((await boss.post(to(a.ws, 'plan'), { plan: 'free' })).status, 400);
});
test('a paused customer is shut out, sends nothing and is charged nothing, and carries on afterwards', async () => {
  const a = await owner(),
    key = (await a.post('/api/app/keys')).json.key,
    api = { authorization: 'Bearer ' + key };
  await a.post('/api/app/conns/gm', { mode: 'test' });
  const [p] = all("SELECT id FROM prospects WHERE ws IS NULL AND email IS NOT NULL AND ty='biz' LIMIT 1"),
    g = {
      nodes: [
        { id: 'n1', k: 'tList', x: 0, y: 0, v: {} },
        { id: 'n2', k: 'email', x: 0, y: 120, v: { sub: 'Hi', msg: 'Hello {first name}' } },
      ],
      edges: [{ a: 'n1', p: 0, b: 'n2' }],
    };
  saveLeads(a.ws, [p.id], 'L');
  const made = await a.post('/api/app/autos', { id: 'a_paused1234', name: 'Hello', nodes: g.nodes, edges: g.edges });
  assert.equal(made.status, 200, made.text);
  const aid = get('SELECT id FROM autos WHERE ws=?', a.ws)!.id as string;
  run(
    'UPDATE autos SET live=1, rules=? WHERE id=?',
    JSON.stringify({ from: '00:00', to: '23:59', cap: '50', stop: true, budget: '200', wk: false }),
    aid,
  );
  enroll(auto(aid)!, [p.id]);
  const sent = () =>
    get('SELECT COUNT(*) n FROM msgs m JOIN convs c ON c.id=m.conv WHERE c.ws=? AND m.side=1', a.ws)!.n as number;
  assert.equal((await boss.post(to(a.ws, 'pause'), { on: true, why: 'Spam reports', tell: true })).status, 200);
  assert.match(mails(a.email).at(-1)!, /account is paused/);
  assert.equal(last().why, 'Spam reports');
  const boot = await a.get('/api/app/boot');
  assert.equal(boot.status, 403);
  assert.match(boot.json.error, /paused/);
  assert.equal((await a.post('/api/app/leads', { ids: [p.id], list: 'M' })).status, 403);
  assert.equal((await client().get('/v1/leads', api)).status, 403);
  run('UPDATE runs SET wake=0 WHERE auto=?', aid);
  await tick();
  await advance(get('SELECT id FROM runs WHERE auto=?', aid)!.id);
  assert.equal(sent(), 0);
  await assert.rejects(send(a.ws, { ch: 'Email', prospect: p.id, text: 'x', side: 1 } as any), /paused/);
  run('UPDATE workspaces SET plan_until=? WHERE id=?', clock.now() - 1000, a.ws);
  await renew();
  assert.equal(plan(a.ws).plan, 'agency', 'a paused plan is left alone');
  await receive(a.ws, { ch: 'Email', addr: 'new@lead.example', name: 'New Lead', text: 'Hello, how much is it?' });
  assert.equal(get('SELECT COUNT(*) n FROM convs WHERE ws=? AND inbound=1', a.ws)!.n, 1, 'messages that come in are kept');
  run('UPDATE workspaces SET plan_until=? WHERE id=?', clock.now() + 9e9, a.ws);
  assert.equal((await boss.post(to(a.ws, 'pause'), { on: false })).status, 200);
  assert.equal((await a.get('/api/app/boot')).status, 200);
  assert.equal((await client().get('/v1/leads', api)).status, 200);
  await tick();
  const each = all(
    'SELECT c.prospect, COUNT(*) n FROM msgs m JOIN convs c ON c.id=m.conv WHERE c.ws=? AND m.side=1 GROUP BY c.prospect',
    a.ws,
  );
  assert.ok(each.some((x) => x.prospect === p.id));
  assert.ok(
    each.every((x) => x.n === 1),
    'nobody is written to twice',
  );
  assert.equal((await boss.post(to(a.ws, 'autos/off'))).status, 200);
  assert.equal(get('SELECT live FROM autos WHERE id=?', aid)!.live, 0);
  const mine = get('SELECT ws FROM members WHERE email=?', 'boss@test.example')!.ws;
  assert.equal((await boss.post(to(mine, 'pause'), { on: true })).status, 400, 'an admin cannot lock themselves out');
  assert.equal((await boss.post(to(mine, 'delete'), { name: 'Boss' })).status, 400);
});
test('a person can be confirmed, blocked, let back in, signed out and helped with a lost phone', async () => {
  const c = client(),
    email = 'stuck@test.example';
  await c.post('/api/auth/signup', { email, pass: 'password-1' });
  const id = uid(email),
    act = (what: string) => boss.post(`${A}/people/${id}/${what}`);
  assert.equal((await boss.get(A + '/customers?state=new&q=' + email)).json.total, 1);
  const n = mails(email).length;
  assert.equal((await act('code')).status, 200);
  assert.equal(mails(email).length, n + 1);
  assert.equal((await act('confirm')).status, 200);
  assert.equal((await c.get('/api/app/boot')).status, 200);
  assert.equal((await act('reset')).status, 200);
  assert.match(mails(email).at(-1)!, /\/reset\//);
  run('UPDATE users SET two=1, totp=? WHERE id=?', seal('JBSWY3DPEHPK3PXP'), id);
  assert.equal((await act('two')).status, 200);
  assert.deepEqual({ ...get('SELECT two,totp FROM users WHERE id=?', id)! }, { two: 0, totp: null });
  assert.equal((await c.get('/api/app/boot')).status, 401, 'signed out everywhere');
  assert.equal((await c.post('/api/auth/login', { email, pass: 'password-1' })).status, 200);
  assert.equal((await act('block')).status, 200);
  assert.equal((await c.get('/api/app/boot')).status, 401);
  const r = await c.post('/api/auth/login', { email, pass: 'password-1' });
  assert.deepEqual([r.status, /blocked/.test(r.json.error)], [403, true]);
  assert.equal((await c.post('/api/auth/login', { email, pass: 'wrong' })).status, 401, 'a stranger learns nothing');
  const link = mails(email)
    .join('')
    .match(/\/reset\/(\S+)/)![1];
  assert.equal((await c.post('/api/auth/reset', { token: link, pass: 'password-9' })).status, 403);
  assert.equal((await c.get('/api/app/boot')).status, 401);
  assert.equal((await act('unblock')).status, 200);
  assert.equal((await c.post('/api/auth/login', { email, pass: 'password-9' })).status, 200);
  assert.equal((await act('out')).status, 200);
  assert.equal((await c.get('/api/app/boot')).status, 401);
  for (const what of ['block', 'two', 'delete'])
    assert.equal(
      (await boss.post(`${A}/people/${uid('second@test.example')}/${what}`)).status,
      400,
      'not another admin: ' + what,
    );
  assert.equal((await act('delete')).status, 400, 'the only owner goes with the customer');
});
test('deleting a customer removes everything of theirs, and nothing of others', async () => {
  const a = await owner(),
    b = await owner(),
    key = (await a.post('/api/app/keys')).json.key;
  await a.put('/api/app/settings', { cfg: { biz: 'Gone Ltd' } });
  // Someone who works in both teams keeps their account.
  insert('members', {
    id: 'm_both',
    ws: a.ws,
    user: uid(b.email),
    email: b.email,
    name: 'Both',
    role: 'Member',
    cap: '200',
    created: clock.now(),
  });
  await client().post('/v1/leads', { name: 'Lead of Gone', email: 'lead@gone.example' }, { authorization: 'Bearer ' + key });
  await receive(a.ws, { ch: 'Email', addr: 'lead@gone.example', text: 'Hello?' });
  spend(a.ws, 3, { kind: 'ai', what: 'x', place: 'Inbox' });
  await boss.post(to(a.ws, 'credits'), { n: 10, paid: 100, tell: false });
  await b.post('/api/app/leads', { ids: [all('SELECT id FROM prospects WHERE ws IS NULL LIMIT 1')[0].id], list: 'Mine' });
  assert.equal((await boss.post(to(a.ws, 'delete'), { name: 'Wrong' })).status, 400);
  assert.equal((await boss.post(to(a.ws, 'delete'), { name: 'gone ltd' })).status, 200);
  const cols = all(
    "SELECT m.name t FROM sqlite_master m JOIN pragma_table_info(m.name) c WHERE m.type='table' AND c.name='ws'",
  ).map((x) => x.t);
  for (const t of cols)
    if (!['payments', 'admin_log'].includes(t)) assert.equal(get(`SELECT COUNT(*) n FROM ${t} WHERE ws=?`, a.ws)!.n, 0, t);
  assert.equal(get('SELECT COUNT(*) n FROM users WHERE email=?', a.email)!.n, 0);
  assert.equal(get('SELECT COUNT(*) n FROM users WHERE email=?', b.email)!.n, 1);
  assert.equal((await b.get('/api/app/boot')).json.leads.length, 1);
  assert.equal((await a.get('/api/app/boot')).status, 401);
  assert.equal((await client().get('/v1/leads', { authorization: 'Bearer ' + key })).status, 401);
  // The money stays in the books, under the old name.
  const p = (await boss.get(A + '/payments')).json.rows.find((x: any) => x.ws === a.ws);
  assert.deepEqual([p.name, p.gone, p.amount], ['Gone Ltd (deleted)', true, 100]);
});
test('payments are listed, added up per currency and checked again with Paystack', async () => {
  const a = await owner('free'),
    at = clock.now(),
    pay = (ref: string, o: object) =>
      insert('payments', {
        ref,
        ws: a.ws,
        user: null,
        n: 500,
        amount: 750000,
        status: 'pending',
        at,
        plan: null,
        currency: 'NGN',
        ...o,
      });
  pay('lyone', {});
  pay('lyold', { at: at - 3 * 864e5 });
  pay('lyplanbad', { status: 'failed', plan: 'growth' });
  pay('lyusd', { status: 'paid', currency: 'USD', amount: 1000 });
  const list = async (q: string) => (await boss.get(`${A}/payments?q=${a.email}&${q}`)).json,
    refs = async (q: string) => (await list(q)).rows.map((x: any) => x.ref).sort();
  assert.deepEqual(await refs(''), ['lyold', 'lyone', 'lyplanbad', 'lyusd']);
  assert.deepEqual(await refs('days=7&state=left'), ['lyold']);
  assert.deepEqual(await refs('state=pending'), ['lyone']);
  assert.deepEqual(await refs('state=failed'), ['lyplanbad']);
  assert.deepEqual((await list('')).sums, [{ currency: 'USD', n: 10, many: 1 }]);
  assert.equal((await boss.post(A + '/payments/lyone/check')).status, 400, 'Paystack is not set up');
  const real = globalThis.fetch;
  let status = 'abandoned';
  env.paystackKey = 'sk';
  globalThis.fetch = (async () =>
    Response.json({ status: true, data: { status, amount: 750000, currency: 'NGN', customer: { email: 'x' } } })) as typeof fetch;
  try {
    assert.match((await boss.post(A + '/payments/lyone/check')).json.say, /has not received/);
    assert.equal(credits(a.ws), 200);
    status = 'success';
    for (let i = 0; i < 2; i++) assert.match((await boss.post(A + '/payments/lyone/check')).json.say, /paid/);
    assert.equal(credits(a.ws), 700, 'handed over once');
    await boss.post(A + '/payments/lyone/refunded', {});
    assert.equal(credits(a.ws), 700);
    const { confirm } = await import('../server/payments.ts');
    assert.equal(await confirm('lyone'), false, 'a late message from Paystack does not pay it again');
    assert.equal(credits(a.ws), 700);
  } finally {
    globalThis.fetch = real;
    env.paystackKey = '';
  }
  const csv = await boss.get(A + '/payments.csv?q=' + a.email);
  assert.equal(csv.text.trim().split('\r\n').length, 5);
  assert.match(csv.text, /not finished/);
});
test('the overview counts what is really there', async () => {
  const o0 = (await boss.get(A + '/overview?days=30')).json,
    a = await owner('free');
  spend(a.ws, 7, { kind: 'email', what: 'x', place: 'Find' });
  insert('ledger', { ws: a.ws, user: null, auto: null, kind: 'wa', what: 'x', place: 'y', n: 5, at: clock.now() - 45 * 864e5 });
  await boss.post(to(a.ws, 'credits'), { n: 1, paid: 2500.5, tell: false });
  const o = (await boss.get(A + '/overview?days=30')).json,
    sum = (L: { n: number }[]) => L.reduce((t, x) => t + x.n, 0);
  assert.equal(o.total, o0.total + 1);
  assert.equal(o.total, get('SELECT COUNT(*) n FROM workspaces')!.n);
  assert.equal(o.joined.n, o0.joined.n + 1);
  assert.equal(o.used.n, o0.used.n + 7);
  assert.equal(o.used.was, o0.used.was + 5);
  assert.equal(o.money[0].currency, 'NGN');
  assert.equal(o.money[0].n, o0.money[0].n + 2500.5);
  assert.equal(o.money[0].chart.length, 30);
  assert.equal(sum(o.money[0].chart), o.money[0].n);
  assert.equal(o.money[1].currency, 'USD', 'dollars are counted on their own');
  for (const k of ['joined', 'used']) assert.equal(sum(o.charts[k]), o[k].n, k);
  assert.equal(sum(o.plans), o.total);
  for (const [days, n] of [
    [7, 7],
    [90, 13],
    [365, 12],
  ]) {
    const x = (await boss.get(`${A}/overview?days=${days}`)).json;
    assert.equal(x.charts.used.length, n);
    assert.equal(sum(x.charts.used), x.used.n);
  }
  const k = (await boss.get(A + '/credits?days=90')).json;
  assert.ok(k.top.some((x: any) => x.id === a.ws && x.n === 12));
  assert.equal(k.used.n, sum(k.chart));
  const text =
    (await boss.get(A + '/customers/' + a.ws)).text + (await boss.get(A + '/people')).text + (await boss.get(A + '/system')).text;
  for (const u of all('SELECT pass,totp FROM users WHERE pass IS NOT NULL'))
    assert.ok(!text.includes(u.pass) && !(u.totp && text.includes(u.totp)));
  assert.ok(!/config|pay_auth|hookSecret|whsec_/.test(text));
});
test('AI tokens are counted for the customer who used them', async () => {
  const srv = http.createServer((q, r) => {
    q.resume().on('end', () => {
      r.setHeader('content-type', 'application/json');
      r.end(
        JSON.stringify({
          id: 'msg_1',
          type: 'message',
          role: 'assistant',
          model: 'x',
          stop_reason: 'end_turn',
          content: [{ type: 'text', text: '{"want":"Question","summary":"Asked a price","reply":"Hello"}' }],
          usage: { input_tokens: 100, cache_read_input_tokens: 20, output_tokens: 30 },
        }),
      );
    });
  });
  await new Promise<void>((ok) => srv.listen(0, ok));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(srv.address() as any).port}`;
  process.env.ANTHROPIC_API_KEY = 'test';
  env.aiOn = true;
  try {
    const a = await owner(),
      b = await owner(),
      hear = (ws: string) => receive(ws, { ch: 'Email', addr: 'x@y.example', text: 'How much is it?' }),
      used = (ws: string) => ({ ...get('SELECT SUM(calls) calls,SUM(tin) tin,SUM(tout) tout FROM ai_use WHERE ws=?', ws)! });
    await Promise.all([hear(a.ws), hear(b.ws)]);
    await hear(a.ws);
    assert.deepEqual(used(a.ws), { calls: 2, tin: 240, tout: 60 });
    assert.deepEqual(used(b.ws), { calls: 1, tin: 120, tout: 30 });
    await boss.post(to(b.ws, 'pause'), { on: true, tell: false });
    await hear(b.ws);
    assert.equal(used(b.ws).calls, 1, 'a paused customer costs nothing');
    const top = (await boss.get(A + '/credits')).json;
    assert.equal(top.top.find((x: any) => x.id === a.ws).tin, 240);
  } finally {
    env.aiOn = false;
    srv.close();
    srv.closeAllConnections();
  }
});
test('messages, removal requests and API keys can be handled here', async () => {
  const c = client();
  await c.post('/api/contact', { name: 'Ann', email: 'ann@x.example', topic: 'Something is broken', text: 'Help' });
  const m = (await boss.get(A + '/messages')).json.rows[0];
  assert.equal(m.text, 'Help');
  await boss.post(`${A}/messages/${m.id}`, { done: true });
  assert.equal((await boss.get(A + '/messages')).json.rows.length, 0);
  assert.equal((await boss.get(A + '/messages?state=done')).json.rows.length, 1);
  const p = get('SELECT id,email FROM prospects WHERE ws IS NULL AND email IS NOT NULL ORDER BY rowid DESC LIMIT 1')!;
  issue('removeok', { what: p.email, name: 'Pat', email: 'pat@x.example' }, 720);
  issue('removeok', { what: 'other@x.example', name: 'Lee', email: 'lee@x.example' }, 720);
  const L = (await boss.get(A + '/messages')).json.removals,
    of = (name: string) => L.find((x: any) => x.name === name).id;
  assert.equal(L.length, 2);
  assert.match((await boss.post(`${A}/removals/${of('Pat')}/yes`)).json.say, /1 record deleted/);
  assert.equal(get('SELECT 1 FROM prospects WHERE id=?', p.id), undefined);
  assert.equal(mails('pat@x.example').length, 1);
  assert.ok(!JSON.stringify(last()).includes(p.email), 'what we were asked to forget is not kept in the log');
  assert.equal((await boss.post(`${A}/removals/${of('Pat')}/yes`)).status, 404);
  assert.equal((await boss.post(`${A}/removals/${of('Lee')}/no`)).status, 200);
  assert.equal(mails('lee@x.example').length, 0);
  const a = await owner(),
    key = (await a.post('/api/app/keys')).json.key,
    k = (await boss.get(A + '/keys?q=' + key.slice(-4))).json.rows[0];
  assert.ok(k.works && !JSON.stringify(k).includes(key));
  assert.equal((await boss.del(`${A}/keys/${k.id}`)).status, 200);
  assert.equal((await client().get('/v1/leads', { authorization: 'Bearer ' + key })).status, 401);
});
test('search treats special characters as plain text, and long lists come in pages', async () => {
  for (const q of ['%', '_', "'", '\\', '" OR 1=1 --']) {
    const r = await boss.get(A + '/customers?q=' + encodeURIComponent(q));
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.total, 0, q);
  }
  for (const s of ['seen', 'used', 'paid', 'credits', 'nonsense'])
    assert.equal((await boss.get(A + '/customers?sort=' + s)).status, 200);
  for (let i = 0; i < 45; i++)
    insert('users', { id: 'u_x' + i, email: `many${i}@x.example`, name: 'M', contact: 'x', created: 1 });
  const a = (await boss.get(A + '/people?q=many')).json,
    b = (await boss.get(A + '/people?q=many&page=1')).json;
  assert.deepEqual([a.total, a.rows.length, b.rows.length], [45, 40, 5]);
  assert.equal(new Set([...a.rows, ...b.rows].map((x: any) => x.id)).size, 45);
});
