import { client, owner } from './api.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { all, clock, get, run } from '../server/db.ts';
import { env } from '../server/env.ts';
import { hmac, seal, totp } from '../server/crypto.ts';
import { tick } from '../server/engine.ts';

const wait = async (ok: () => unknown) => {
  for (let i = 0; i < 200; i++) {
    if (await ok()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('Timed out');
};
const mail = (to: string) => {
  const dir = path.join(process.env.DATA_DIR!, 'outbox');
  return (
    fs
      .readdirSync(dir)
      .sort()
      .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
      .filter((t) => t.startsWith('To: ' + to))
      .pop() || ''
  );
};
const biz = () =>
  all(
    "SELECT id,name,email,phone FROM prospects WHERE ty='biz' AND ws IS NULL AND email IS NOT NULL AND phone IS NOT NULL ORDER BY rowid",
  );
const NODES = {
  nodes: [
    { id: 'n1', k: 'tList', x: 0, y: 0, v: {} },
    { id: 'n2', k: 'email', x: 0, y: 120, v: { sub: 'Hi', msg: 'Hello {first name}' } },
  ],
  edges: [{ a: 'n1', p: 0, b: 'n2' }],
};

test('sign up, sign out, sign in, and guessing is limited', async () => {
  const a = await owner();
  assert.equal((await a.get('/api/app/boot')).status, 200);
  await a.post('/api/auth/logout');
  assert.equal((await a.get('/api/app/boot')).status, 401);
  const b = client();
  assert.equal((await b.post('/api/auth/signup', { email: a.email.toUpperCase(), pass: 'password-1' })).status, 409);
  assert.equal((await b.post('/api/auth/signup', { email: 'x@y.example', pass: 'short' })).status, 400);
  assert.equal((await b.post('/api/auth/login', { email: a.email, pass: 'password-1' })).status, 200);
  const codes: number[] = [];
  for (let i = 0; i < 11; i++)
    codes.push((await client().post('/api/auth/login', { email: 'victim@test.example', pass: 'nope' })).status);
  assert.deepEqual([codes[0], codes[9], codes[10]], [401, 401, 429]);
});
test('requests from other sites are refused', async () => {
  const a = await owner();
  for (const origin of ['https://evil.example', 'null'])
    assert.equal((await a.post('/api/app/keys', {}, { origin })).status, 403);
  assert.equal((await a.post('/api/app/keys', {}, { 'content-type': 'text/plain' })).status, 400);
  assert.equal((await a.post('/api/app/keys', {}, { origin: 'http://localhost' })).status, 200);
});
test('a forgotten password is reset once, and signs out everywhere else', async () => {
  const a = await owner(),
    b = client();
  await b.post('/api/auth/forgot', { email: a.email });
  const token = mail(a.email).match(/\/reset\/(\S+)/)![1];
  assert.equal((await b.post('/api/auth/reset', { token, pass: 'password-2' })).status, 200);
  assert.equal((await b.get('/api/app/boot')).status, 200);
  assert.equal((await a.get('/api/app/boot')).status, 401);
  assert.equal((await client().post('/api/auth/reset', { token, pass: 'password-3' })).status, 404);
  assert.equal((await client().post('/api/auth/login', { email: a.email, pass: 'password-1' })).status, 401);
  assert.equal(
    (await client().post('/api/auth/forgot', { email: 'nobody@test.example' })).status,
    200,
    'does not say who has an account',
  );
});
test('two-step sign-in', async () => {
  const a = await owner(),
    { secret, qr } = (await a.post('/api/2fa/start')).json;
  assert.match(qr, /^data:image\/png/);
  assert.equal((await a.post('/api/2fa/on', { code: '000000' })).status, 400);
  assert.equal((await a.post('/api/2fa/on', { code: totp(secret) })).status, 200);
  const b = client(),
    r = await b.post('/api/auth/login', { email: a.email, pass: 'password-1' });
  assert.equal(r.json.two, true);
  assert.equal((await b.get('/api/app/boot')).status, 401);
  assert.equal((await b.post('/api/auth/code', { code: '123' })).status, 401);
  assert.equal((await b.post('/api/auth/code', { code: totp(secret) })).status, 200);
  assert.equal((await b.get('/api/app/boot')).status, 200);
});
test('invitations, roles and monthly limits', async () => {
  const a = await owner();
  await a.put('/api/app/settings', { cfg: { biz: 'Bright & Co' } });
  assert.equal((await a.post('/api/app/team', { email: 'mate@test.example' })).status, 200);
  const token = mail('mate@test.example').match(/\/invite\/(\S+)/)![1],
    b = client();
  assert.equal((await b.get('/api/auth/invite/' + token)).json.biz, 'Bright & Co');
  assert.equal((await b.post('/api/auth/invite', { token, pass: 'password-9' })).status, 200);
  assert.equal((await client().post('/api/auth/invite', { token, pass: 'password-9' })).status, 404);
  const boot = (await b.get('/api/app/boot')).json;
  assert.equal(boot.user.role, 'Member');
  const m = boot.team.find((x: any) => x.mail === 'mate@test.example'),
    ids = biz().map((x) => x.id);
  assert.equal((await b.post('/api/app/keys')).status, 403);
  assert.equal((await b.put('/api/app/settings', { tone: 'Short' })).status, 403);
  assert.equal((await b.post('/api/app/leads', { ids: [ids[0]], list: 'L' })).status, 200);
  run('UPDATE workspaces SET credits=5000 WHERE id=?', a.ws);
  run("UPDATE members SET cap='200' WHERE id=?", m.id);
  const people = all('SELECT id FROM prospects WHERE phone IS NOT NULL AND ws IS NULL').map((x) => x.id);
  const over = await b.post('/api/app/pay', { k: 'phone', ids: people.slice(0, 200) });
  assert.equal(over.status, 500);
  assert.match(over.json.error, /limit of 200 credits a month/);
  assert.equal(get('SELECT credits FROM workspaces WHERE id=?', a.ws)!.credits, 5000);
  await a.patch('/api/app/team/' + m.id, { role: 'Viewer' });
  assert.equal((await b.post('/api/app/leads', { ids: [ids[1]], list: 'L' })).status, 403);
  assert.equal((await b.get('/api/app/boot')).status, 200);
  const first = boot.team.find((x: any) => x.role === 'Owner');
  assert.equal((await a.del('/api/app/team/' + first.id)).status, 400);
  await a.del('/api/app/team/' + m.id);
  assert.equal((await b.get('/api/app/boot')).status, 401);
});
test('contact details stay hidden until paid for, once', async () => {
  const a = await owner(),
    raw = (await a.get('/api/app/boot')).text;
  for (const p of biz().slice(0, 20)) assert.ok(!raw.includes(p.email) && !raw.includes(p.phone));
  const ids = biz()
      .slice(0, 3)
      .map((x) => x.id),
    r = await a.post('/api/app/pay', { k: 'email', ids });
  assert.equal(r.json.credits, 197);
  assert.equal(r.json.shown[ids[0]].email, biz()[0].email);
  assert.equal((await a.post('/api/app/pay', { k: 'email', ids })).json.credits, 197);
  run('UPDATE workspaces SET credits=4 WHERE id=?', a.ws);
  const no = await a.post('/api/app/pay', { k: 'phone', ids });
  assert.equal(no.status, 402);
  assert.ok(no.json.need > 0);
  assert.equal(get('SELECT credits FROM workspaces WHERE id=?', a.ws)!.credits, 4);
});
test('one workspace can never touch another', async () => {
  const a = await owner(),
    b = await owner(),
    id = 'a_12345678';
  assert.equal((await a.post('/api/app/autos', { id, name: 'Mine', ...NODES })).status, 200);
  assert.equal((await b.put('/api/app/autos/' + id, { name: 'Stolen', rules: {}, ...NODES })).status, 404);
  assert.equal((await b.del('/api/app/autos/' + id)).status, 404);
  assert.equal((await b.post('/api/app/autos/' + id + '/live', { on: true })).status, 404);
  assert.equal((await b.get('/api/app/autos/' + id + '/runs')).status, 404);
  const conv = (await a.post('/api/app/test/inbound', { ch: 'Email', addr: 'k@test.example', text: 'Hello' })).json.conv;
  assert.equal((await b.post(`/api/app/convs/${conv}/send`, { text: 'x' })).status, 404);
  await a.post('/api/app/deals', { name: 'D', next: '' });
  const d = get('SELECT id FROM deals WHERE ws=?', a.ws)!.id;
  assert.equal((await b.patch('/api/app/deals/' + d, { val: 1 })).status, 404);
  const p = get('SELECT prospect FROM leads WHERE ws=?', a.ws)!.prospect;
  await b.post('/api/app/leads', { ids: [p], list: 'L' });
  assert.equal(get('SELECT COUNT(*) n FROM leads WHERE ws=?', b.ws)!.n, 0);
});
test('switching on, editing and approving through the API', async () => {
  const a = await owner(),
    id = 'a_abcdefgh',
    gate = {
      nodes: [NODES.nodes[0], { id: 'g', k: 'gate', x: 0, y: 60, v: { to: 'Tasks' } }, NODES.nodes[1]],
      edges: [
        { a: 'n1', p: 0, b: 'g' },
        { a: 'g', p: 0, b: 'n2' },
      ],
    };
  await a.post('/api/app/autos', { id, name: 'Gate', ...gate });
  const no = await a.post(`/api/app/autos/${id}/live`, { on: true });
  assert.equal(no.status, 400);
  assert.match(no.json.error, /Connect/);
  await a.post('/api/app/conns/gm', { mode: 'test' });
  assert.equal((await a.post(`/api/app/autos/${id}/live`, { on: true })).status, 200);
  const loop = { ...gate, edges: [...gate.edges, { a: 'n2', p: 0, b: 'g' }] };
  assert.equal((await a.put('/api/app/autos/' + id, { name: 'x', rules: {}, ...loop })).status, 400);
  while (![2, 3].includes(new Date(clock.now()).getUTCDay()) || new Date(clock.now()).getUTCHours() !== 10) clock.offset += 36e5;
  await a.post('/api/app/leads', { ids: [biz()[0].id], list: 'L' });
  await tick();
  const t = (await a.get('/api/app/boot')).json.tasks[0];
  assert.equal(t.kind, 'Approve');
  assert.equal((await a.post(`/api/app/tasks/${t.id}/finish`, { text: 'Edited by me' })).status, 200);
  await wait(() => get('SELECT 1 FROM msgs m JOIN convs c ON c.id=m.conv WHERE c.ws=? AND m.text=?', a.ws, 'Edited by me'));
  // Deleting the block a lead is waiting at moves them on instead of dropping them.
  await a.post('/api/app/leads', { ids: [biz()[1].id], list: 'L' });
  await tick();
  assert.equal(get("SELECT node FROM runs WHERE auto=? AND status='waiting'", id)!.node, 'g');
  await a.put('/api/app/autos/' + id, { name: 'Gate', rules: {}, ...NODES });
  await tick();
  assert.equal(get('SELECT COUNT(*) n FROM msgs m JOIN convs c ON c.id=m.conv WHERE c.ws=?', a.ws)!.n, 2);
  clock.offset = 0;
});
test('the public API adds leads, avoids duplicates and hides what was not paid for', async () => {
  const a = await owner(),
    key = (await a.post('/api/app/keys')).json.key,
    h = { authorization: 'Bearer ' + key },
    c = client();
  assert.equal((await c.get('/v1/leads')).status, 401);
  const r = await c.post(
    '/v1/leads',
    [
      { name: 'Kemi', email: 'Kemi@shop.example', opt_in: true },
      { name: 'Obi', phone: '+234 800 000 0001' },
    ],
    h,
  );
  assert.equal(r.status, 201);
  assert.deepEqual((await c.post('/v1/leads', { name: 'Kemi again', email: 'kemi@shop.example' }, h)).json.leads, [
    { id: r.json.leads[0].id, new: false },
  ]);
  assert.equal((await c.post('/v1/leads', {}, h)).status, 400);
  await a.post('/api/app/leads', { ids: [biz()[0].id], list: 'L' });
  const L = (await c.get('/v1/leads', h)).json.leads;
  assert.equal(L.length, 3);
  assert.equal(L.find((x: any) => x.name === 'Kemi').email, 'kemi@shop.example');
  assert.equal(L.find((x: any) => x.name === biz()[0].name).email, null);
  assert.equal((await c.post('/v1/signals', { email: 'kemi@shop.example', signal: 'Hiring' }, h)).status, 200);
  const k = (await a.get('/api/app/boot')).json.keys[0];
  await a.del('/api/app/keys/' + k.id);
  assert.equal((await c.get('/v1/leads', h)).status, 401);
});
test('the website form saves the person and starts the right automation', async () => {
  const a = await owner(),
    key = get('SELECT form_key k FROM workspaces WHERE id=?', a.ws)!.k,
    c = client(),
    form = (o: object) =>
      c.post('/f/' + key, new URLSearchParams(o as any).toString(), { 'content-type': 'application/x-www-form-urlencoded' });
  await a.post('/api/app/conns/wa', { mode: 'test' });
  await a.post('/api/app/autos', {
    id: 'a_formform',
    name: 'F',
    nodes: [
      { id: 'n1', k: 'tForm', x: 0, y: 0, v: { msg: 'Demo request' } },
      { id: 'n2', k: 'save', x: 0, y: 1, v: { to: 'Meeting' } },
    ],
    edges: [{ a: 'n1', p: 0, b: 'n2' }],
  });
  assert.equal((await a.post('/api/app/autos/a_formform/live', { on: true })).status, 200);
  assert.match((await c.get('/f/' + key)).text, /<form method="post">/);
  assert.equal((await form({ name: 'No contact' })).status, 400);
  assert.equal((await form({ name: 'Bot', email: 'bot@test.example', website_url: 'x' })).status, 200);
  assert.match(
    (await form({ name: 'Ife <b>', email: 'ife@test.example', message: 'Call me', form: 'Demo request', consent: 'yes' })).text,
    /Thank you/,
  );
  await form({ name: 'Uche', email: 'uche@test.example' });
  await wait(async () => {
    await tick();
    return get("SELECT 1 FROM leads WHERE ws=? AND status='Meeting'", a.ws);
  });
  const L = all('SELECT * FROM leads WHERE ws=? ORDER BY rowid', a.ws);
  assert.deepEqual(
    L.map((l) => [l.list, l.status, l.opt_in, l.note]),
    [
      ['Demo request', 'Meeting', 1, 'Call me'],
      ['Contact form', 'New', 0, ''],
    ],
  );
});
test('provider webhooks need a valid signature and reach the right workspace', async () => {
  const a = await owner(),
    c = client();
  run(
    "INSERT INTO conns(ws,app,mode,label,config,route,created) VALUES(?,'wa','live','x',?,'555',0)",
    a.ws,
    seal({ phoneId: '555', token: 't' }),
  );
  env.metaSecret = 'meta';
  env.tiktokSecret = 'tt';
  env.vapiSecret = 'vapi';
  const b = JSON.stringify({
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: '555' },
              contacts: [{ wa_id: '2348000000099', profile: { name: 'Sade' } }],
              messages: [{ from: '2348000000099', id: 'wamid.1', type: 'text', text: { body: 'How much is it?' } }],
            },
          },
        ],
      },
    ],
  });
  assert.equal((await c.post('/hooks/whatsapp', b)).status, 401);
  assert.equal(
    (await c.post('/hooks/whatsapp', b, { 'x-hub-signature-256': 'sha256=' + hmac('sha256', 'wrong', b) })).status,
    401,
  );
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await c.post('/hooks/whatsapp', b, { 'x-hub-signature-256': 'sha256=' + hmac('sha256', 'meta', b) })).status,
      200,
    );
  await wait(() => get('SELECT 1 FROM convs WHERE ws=? AND draft<>?', a.ws, ''));
  const v = (await a.get('/api/app/boot')).json.convs;
  assert.equal(v.length, 1);
  assert.equal(v[0].who, 'Sade');
  assert.equal(v[0].want, 'Interested');
  assert.equal(v[0].msgs.length, 1, 'a repeated delivery is ignored');
  assert.equal((await c.post('/hooks/tiktok', '{}')).status, 401);
  assert.equal((await c.post('/hooks/vapi', '{}')).status, 401);
  assert.equal((await c.post('/hooks/paystack', '{}')).status, 401);
  env.metaSecret = env.tiktokSecret = env.vapiSecret = '';
});
test('payments add credits once, and only for the right amount', async () => {
  const a = await owner(),
    real = globalThis.fetch;
  env.paystackKey = 'sk';
  process.env.PACK_PRICES = '500:7500';
  let amount = 1,
    ref = '';
  globalThis.fetch = (async (u: any, o: any) => {
    const s = String(u);
    if (s.endsWith('/initialize')) {
      ref = JSON.parse(o.body).reference;
      return Response.json({ status: true, data: { authorization_url: 'https://pay.example/x' } });
    }
    return Response.json({
      status: true,
      data: {
        status: 'success',
        amount,
        currency: 'NGN',
        authorization: { reusable: true, authorization_code: 'AUTH' },
        customer: { email: 'x' },
      },
    });
  }) as typeof fetch;
  try {
    assert.equal((await a.post('/api/app/credits/buy', { n: 500 })).json.url, 'https://pay.example/x');
    const credits = () => get('SELECT credits FROM workspaces WHERE id=?', a.ws)!.credits,
      say = async () => {
        const b = JSON.stringify({ event: 'charge.success', data: { reference: ref } });
        return (await client().post('/hooks/paystack', b, { 'x-paystack-signature': hmac('sha512', 'sk', b) })).status;
      };
    await say();
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(credits(), 200, 'the amount was wrong');
    amount = 750000;
    await Promise.all([say(), say(), say()]);
    await wait(() => credits() === 700);
    await say();
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(credits(), 700);
    assert.equal((await a.put('/api/app/settings', { topup: true })).status, 200);
  } finally {
    globalThis.fetch = real;
    env.paystackKey = '';
    delete process.env.PACK_PRICES;
  }
});
test('events are sent to the customer’s address with a signature they can check', async () => {
  const a = await owner(),
    got: { b: string; s: string }[] = [],
    srv = http.createServer((q, r) => {
      let b = '';
      q.on('data', (d) => (b += d));
      q.on('end', () => {
        got.push({ b, s: String(q.headers['x-leadyard-signature']) });
        r.end('ok');
      });
    });
  await new Promise<void>((r) => srv.listen(0, r));
  const url = `http://127.0.0.1:${(srv.address() as any).port}/in`;
  await a.put('/api/app/settings', { cfg: { hook: url }, evs: ['New lead saved'] });
  const key = (await a.post('/api/app/keys')).json.key,
    secret = (await client().get('/v1/webhook', { authorization: 'Bearer ' + key })).json.secret;
  assert.ok(secret && !(await a.get('/api/app/boot')).text.includes(secret), 'browsers never see it');
  assert.equal((await a.post('/api/app/hook/ping')).json.status, 200);
  await a.post('/api/app/leads', { ids: [biz()[0].id], list: 'L' });
  await wait(() => got.length === 2);
  srv.close();
  srv.closeAllConnections();
  for (const g of got) assert.equal(g.s, 'sha256=' + crypto.createHmac('sha256', secret).update(g.b).digest('hex'));
  assert.equal(JSON.parse(got[1].b).event, 'New lead saved');
});
test('exports are complete and safe to open in a spreadsheet', async () => {
  const a = await owner();
  const key = (await a.post('/api/app/keys')).json.key;
  await client().post('/v1/leads', { name: '=HYPERLINK("x")', email: 'f@test.example' }, { authorization: 'Bearer ' + key });
  const id = get('SELECT prospect FROM leads WHERE ws=?', a.ws)!.prospect,
    csv = (await a.post('/api/app/csv', { ids: [id] })).text;
  assert.match(csv, /'=HYPERLINK/);
  assert.match(csv, /f@test\.example/);
  const zip = unzipSync(new Uint8Array(await (await a.raw('/api/app/export.zip')).arrayBuffer()));
  assert.match(strFromU8(zip['leads.csv']), /HYPERLINK/);
  assert.deepEqual(Object.keys(zip).sort(), [
    'automations.json',
    'credits.csv',
    'deals.csv',
    'leads.csv',
    'messages.csv',
    'tasks.csv',
  ]);
});
