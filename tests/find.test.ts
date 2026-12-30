// Looking for leads: nothing is there before a search, listings come from the open maps, and people from Hunter are paid for once.
import { client, owner } from './api.ts';
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { all, clock, get, run } from '../server/db.ts';
import { env } from '../server/env.ts';
import { readSearch } from '../shared/leads.ts';

const real = globalThis.fetch,
  F = (o: Record<string, string[]>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { in: v, out: [] }])),
  credits = (ws: string) => get('SELECT credits FROM workspaces WHERE id=?', ws)!.credits;
before(async () => {
  env.sampleLeads = false;
  env.osm = false;
  env.overture = true;
  // A city that is already on disk is not downloaded again.
  const dir = path.join(process.env.DATA_DIR!, 'places');
  fs.mkdirSync(dir, { recursive: true });
  const { DuckDBInstance } = await import('@duckdb/node-api'),
    c = await (await DuckDBInstance.create(':memory:')).connect();
  await c.run(`COPY (
    SELECT * FROM (VALUES
      ('a','Sea View','restaurant','restaurant',0.9,'https://seaview.example','hi@seaview.example','+2341',['https://instagram.com/seaview'],'1 Beach Rd'),
      ('b','Mama Put','restaurant','restaurant',0.8,NULL,NULL,'+2342',[],NULL),
      ('c','mama put','restaurant','restaurant',0.7,NULL,NULL,NULL,[],NULL),
      ('d','Grand Hotel','hotel','hotel',0.9,'https://grand.example',NULL,NULL,[],NULL),
      ('e','Ikeja Solar Works','solar_installation','solar_installation',0.9,NULL,NULL,'+2343',[],NULL)
    ) t(id,name,cat,tax,conf,web,email,phone,socials,addr)
    UNION ALL
    SELECT 'k'||i, 'Kitchen '||i, 'restaurant','restaurant',0.6,NULL,NULL,NULL,[],NULL FROM range(120) r(i)
  ) TO '${path.join(dir, 'lagos.parquet').replace(/\\/g, '/').replace(/'/g, "''")}' (FORMAT parquet)`);
});

test('a description becomes a search', () => {
  const r = (q: string, on?: string) => readSearch(q, on);
  assert.deepEqual(
    r('Restaurants in Lagos with no website').f,
    F({ ind: ['Restaurants'], city: ['Lagos'], site: ['No website'] }),
  );
  assert.equal(r('Restaurants in Lagos with no website').type, 'biz');
  const solar = r('generator repairs in Abuja');
  assert.equal(solar.word, 'generator repair');
  assert.deepEqual(solar.f.city.in, ['Abuja']);
  assert.equal(r('people at paystack.com').site, 'paystack.com');
  assert.equal(r('people at paystack.com').type, 'ppl');
  assert.equal(r('hotels in Atlantis').place, 'Atlantis');
  assert.equal(r('solar', 'cmp').type, 'cmp', 'stays on the open tab when nothing says otherwise');
});
test('there is nothing before the first search, and a search shows real listings', async () => {
  const a = await owner(),
    boot = async () => (await a.get('/api/app/boot')).json;
  let b = await boot();
  assert.deepEqual([b.finds, b.catalog?.length || 0], [[], 0]);
  const r = await a.post('/api/app/find', { type: 'biz', f: F({ ind: ['Restaurants'], city: ['Lagos'] }) });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.from, 'Overture Maps');
  assert.equal(r.json.name, 'Restaurants in Lagos');
  assert.equal(r.json.total, 122, 'the same place listed twice counts once, and the hotel does not');
  assert.equal(r.json.ids.length, 100);
  assert.equal(r.json.used, 0);
  assert.equal(credits(a.ws), 200, 'looking for businesses is free');
  const first = get('SELECT * FROM prospects WHERE id=?', r.json.ids[0])!;
  assert.deepEqual([first.name, first.email, first.source], ['Sea View', 'hi@seaview.example', 'Overture']);
  // An address is only shown once it is paid for.
  b = await boot();
  assert.equal(b.finds.length, 1);
  assert.ok(!JSON.stringify(b).includes('hi@seaview.example'));

  const more = (await a.post('/api/app/find', { type: 'biz', f: F({ ind: ['Restaurants'], city: ['Lagos'] }), more: r.json.id }))
    .json;
  assert.equal(more.ids.length, 122);
  assert.equal((await boot()).finds.length, 1, 'the next page is part of the same search');
  const again = (await a.post('/api/app/find', { type: 'biz', f: F({ ind: ['Restaurants'], city: ['Lagos'] }) })).json;
  assert.equal(again.again, true);
  assert.equal(again.ids.length, 122);
});
test('words and filters narrow a search down', async () => {
  const a = await owner(),
    find = async (f: object, word = '') => (await a.post('/api/app/find', { type: 'biz', f, word })).json;
  const solar = await find(F({ city: ['Lagos'] }), 'solar');
  assert.equal(solar.total, 1);
  assert.equal(get('SELECT name FROM prospects WHERE id=?', solar.ids[0])!.name, 'Ikeja Solar Works');
  const none = await find(F({ ind: ['Restaurants'], city: ['Lagos'], site: ['No website'] }));
  assert.equal(none.total, 121);
  assert.equal(none.name, 'Restaurants in Lagos with no website');
  assert.equal((await find(F({ city: ['Lagos'] }), "zebra' OR 1=1 --")).total, 0, 'words cannot change the question');
});
test('searches can be opened again and cleared, by their own workspace only', async () => {
  const a = await owner(),
    b = await owner(),
    { id } = (await a.post('/api/app/find', { type: 'biz', f: F({ ind: ['Hotels'], city: ['Lagos'] }) })).json;
  assert.equal((await a.get('/api/app/finds/' + id)).json.ids.length, 1);
  assert.equal((await b.get('/api/app/finds/' + id)).status, 404);
  assert.equal((await client().get('/api/app/finds/' + id)).status, 401);
  assert.equal((await b.del('/api/app/finds')).status, 200);
  assert.equal((await a.get('/api/app/finds/' + id)).status, 200);
  await a.del('/api/app/finds');
  assert.equal((await a.get('/api/app/finds/' + id)).status, 404);
});
test('a search that no source can answer says so', async () => {
  const a = await owner();
  for (const type of ['ppl', 'cmp', 'soc']) {
    const r = await a.post('/api/app/find', { type, f: {} });
    assert.equal(r.status, 400);
    assert.match(r.json.error, /not switched on yet/);
  }
});

/** A small Hunter: ten companies with six people each, of whom it gives as many as it is asked for. */
function hunter() {
  const seen: { path: string; q: URLSearchParams; body: any; key: string }[] = [];
  let down = false;
  globalThis.fetch = (async (u: any, o: any) => {
    const x = new URL(String(u));
    if (x.host !== 'api.hunter.io') return new Response('', { status: 404 });
    seen.push({ path: x.pathname, q: x.searchParams, body: o.body && JSON.parse(o.body), key: o.headers['x-api-key'] });
    if (down) return Response.json({ errors: [{ details: 'Try later' }] }, { status: 500 });
    if (x.pathname === '/v2/discover')
      return Response.json({
        data: Array.from({ length: 10 }, (_, i) => ({
          domain: `firm${i}.example`,
          organization: 'Firm ' + i,
          emails_count: { total: 6, personal: 6 },
        })),
      });
    const domain = x.searchParams.get('domain')!,
      at = Number(x.searchParams.get('offset') || 0),
      n = Number(x.searchParams.get('limit'));
    return Response.json({
      data: {
        organization: domain,
        emails: Array.from({ length: Math.max(0, Math.min(n, (domain === 'big.example' ? 25 : 6) - at)) }, (_, i) => ({
          value: `p${at + i}@${domain}`,
          first_name: 'Person',
          last_name: 'No ' + (at + i),
          position: 'Chief Executive Officer',
          department: 'executive',
          verification: { status: 'valid' },
        })),
      },
    });
  }) as typeof fetch;
  env.hunterKey = 'hk';
  return {
    seen,
    fail: (x: boolean) => (down = x),
    stop() {
      globalThis.fetch = real;
      env.hunterKey = '';
    },
  };
}
test('people cost one credit each, once, with their address included', async () => {
  const a = await owner(),
    h = hunter();
  try {
    const f = F({ ind: ['Software'], level: ['Founder'], city: ['Lagos'] }),
      r = await a.post('/api/app/find', { type: 'ppl', f });
    assert.equal(r.status, 200, r.text);
    assert.deepEqual([r.json.ids.length, r.json.used, credits(a.ws)], [20, 20, 180]);
    assert.equal(h.seen[0].key, 'hk');
    assert.deepEqual(h.seen[0].body.headquarters_location, { include: [{ city: 'Lagos', country: 'NG' }] });
    assert.equal(h.seen[1].q.get('seniority'), 'executive');
    assert.equal(h.seen.length, 6, 'a few people from each company');
    // Their address is there without paying a second time.
    const id = r.json.ids[0],
      row = (await a.get('/api/app/boot')).json;
    assert.ok(JSON.stringify(row).includes('p0@firm0.example'));
    assert.equal((await a.post('/api/app/pay', { k: 'email', ids: [id] })).status, 200);
    assert.equal(credits(a.ws), 180);
    // The same search again is answered from what we have.
    assert.equal((await a.post('/api/app/find', { type: 'ppl', f })).json.again, true);
    assert.equal(h.seen.length, 6);
    // Later on, people who are known already cost nothing.
    run('UPDATE finds SET at=at-7e5 WHERE ws=?', a.ws);
    assert.equal((await a.post('/api/app/find', { type: 'ppl', f })).json.used, 0);
    assert.equal(credits(a.ws), 180);
    const more = (await a.post('/api/app/find', { type: 'ppl', f, more: r.json.id })).json;
    assert.equal(more.ids.length >= 20, true);
  } finally {
    h.stop();
  }
});
test('the next page brings other people', async () => {
  const a = await owner(),
    h = hunter();
  try {
    const f = F({ level: ['Founder'] }),
      one = (await a.post('/api/app/find', { type: 'ppl', f })).json,
      two = (await a.post('/api/app/find', { type: 'ppl', f, more: one.id })).json;
    assert.deepEqual([two.ids.length, two.used, credits(a.ws)], [40, 20, 160]);
    const big = (await a.post('/api/app/find', { type: 'ppl', f: {}, site: 'big.example' })).json,
      rest = (await a.post('/api/app/find', { type: 'ppl', f: {}, site: 'big.example', more: big.id })).json;
    assert.deepEqual([big.ids.length, rest.ids.length], [20, 25]);
    assert.equal(credits(a.ws), 135);
  } finally {
    h.stop();
  }
});
test('nobody gets more people than they can pay for, and a failed search costs nothing', async () => {
  const a = await owner(),
    h = hunter();
  try {
    h.fail(true);
    const bad = await a.post('/api/app/find', { type: 'ppl', f: {} });
    assert.equal(bad.status, 502);
    assert.match(bad.json.error, /Nothing was charged/);
    assert.equal(credits(a.ws), 200);
    h.fail(false);
    run('UPDATE workspaces SET credits=3 WHERE id=?', a.ws);
    assert.equal((await a.post('/api/app/find', { type: 'ppl', f: {} })).json.ids.length, 3);
    assert.equal(credits(a.ws), 0);
    const n = h.seen.length;
    assert.equal((await a.post('/api/app/find', { type: 'ppl', f: F({ level: ['Head'] }) })).status, 402);
    assert.equal(h.seen.length, n, 'Hunter is not asked when there is nothing to pay with');
  } finally {
    h.stop();
  }
});
test('companies are free, and their address is looked up when it is paid for', async () => {
  const a = await owner(),
    h = hunter();
  try {
    const r = (await a.post('/api/app/find', { type: 'cmp', f: F({ ind: ['Logistics'] }) })).json;
    assert.deepEqual([r.ids.length, r.used, credits(a.ws)], [10, 0, 200]);
    assert.equal((await a.post('/api/app/pay', { k: 'email', ids: [r.ids[0]] })).status, 200);
    assert.equal(credits(a.ws), 199);
    assert.equal(get('SELECT email FROM prospects WHERE id=?', r.ids[0])!.email, 'p0@firm0.example');
  } finally {
    h.stop();
  }
});
test('only the latest searches are kept', async () => {
  const a = await owner();
  for (let i = 0; i < 55; i++) {
    clock.offset += 1000;
    const r = await a.post('/api/app/find', { type: 'biz', f: F({ city: ['Lagos'] }), word: 'solar w' + i });
    assert.equal(r.status, 200, r.text);
  }
  assert.equal(all('SELECT id FROM finds WHERE ws=?', a.ws).length, 50);
});
