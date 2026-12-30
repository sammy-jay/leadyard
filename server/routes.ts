// The app's own API. Every route checks who is asking and only touches their workspace.
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { strToU8, zipSync } from 'fflate';
import { z } from 'zod';
import { all, clock, get, id, insert, run, tx } from './db.ts';
import { VERCEL, env } from './env.ts';
import { later, together } from './turns.ts';
import { toldSince } from './share.ts';
import { sha, token } from './crypto.ts';
import { assist, rewrite, shorten, validGraph } from './ai.ts';
import { body, can, fail, invite, limit, nameOf, ownPages, signedIn } from './auth.ts';
import type { Vars } from './auth.ts';
import { post, sign } from './alerts.ts';
import { ownerName, send } from './channels.ts';
import { connect, connectLive } from './connect.ts';
import { approve, auto, enroll, problems, researchLead, setLive } from './engine.ts';
import { freeSlots, offerText } from './google.ts';
import { receive } from './inbound.ts';
import { checkout, providerOf } from './payments.ts';
import { choose } from './billing.ts';
import { CURRENCIES, CUR_NAME, PLAN_IDS } from '../shared/plans.ts';
import type { PlanId } from '../shared/plans.ts';
import { catalog, slices, SLICES } from './slices.ts';
import { contactsIn, findLive, lookup, pageText, paidSearch, readSite, scan, siteFacts, sources, upsert } from './sources.ts';
import type { Looked } from './sources.ts';
import { at } from '../shared/time.ts';
import {
  NoCredits,
  addCredits,
  addDeal,
  addTask,
  emit,
  hooks,
  lead,
  listen,
  patchSettings,
  planOf,
  prospect,
  saveLeads,
  setStatus,
  settings,
  spend,
  tzOf,
} from './workspace.ts';
import { K, PRICE } from '../shared/blocks.ts';
import type { Graph as GraphT } from '../shared/blocks.ts';
import { APPS, STAGE, ST, TYPES, plural, slug } from '../shared/leads.ts';
import { MAXROWS, readRows } from '../shared/rows.ts';
import type { Given } from '../shared/rows.ts';
import type { Row } from '../shared/leads.ts';

export const app = new Hono<Vars>();
app.use('/api/*', ownPages);
const Str = z.string().max(20000),
  Ids = z.array(z.string().max(80)).min(1, 'Pick at least one lead.').max(1000);
const member = can('Member'),
  owner = can('Owner');
app.use('/api/app/*', signedIn);

app.get('/api/app/boot', (c) => c.json({ ...slices(c.get('ws'), c.get('user')), catalog: catalog(c.get('ws')) }));
app.get('/api/app/catalog', (c) => c.json({ catalog: catalog(c.get('ws')) }));
app.get('/api/app/slices', (c) =>
  c.json(
    slices(
      c.get('ws'),
      c.get('user'),
      (c.req.query('names') || '').split(',').filter((n) => SLICES[n]),
    ),
  ),
);
app.get('/api/app/events', (c) => {
  // On Vercel a connection cannot stay open for hours, so the browser asks again every few seconds. The number says how far it got.
  if (VERCEL) {
    const last = c.req.header('last-event-id'),
      { n, news } = toldSince(c.get('ws'), Number(last ?? NaN)),
      say = last === undefined ? [{ polls: true }] : news || [{ slices: [...Object.keys(SLICES), 'catalog'] }];
    return c.body(`retry: 5000\nid: ${n}\n` + say.map((m) => 'data: ' + JSON.stringify(m) + '\n\n').join('') + '\n', 200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
    });
  }
  const r = streamSSE(c, async (s) => {
    const q: string[] = [];
    let wake = () => {};
    const off = listen(c.get('ws'), (m) => {
      q.push(JSON.stringify(m));
      wake();
    });
    s.onAbort(() => {
      off();
      wake();
    });
    await s.writeSSE({ data: '{}' });
    while (!s.aborted) {
      while (q.length) await s.writeSSE({ data: q.shift()! });
      let t: NodeJS.Timeout;
      await new Promise<void>((r) => {
        wake = r;
        t = setTimeout(r, 25000);
      });
      clearTimeout(t!);
      if (!q.length && !s.aborted) await s.writeSSE({ event: 'ping', data: '' });
    }
  });
  // "no-transform" keeps Next.js and proxies from holding messages back to compress them.
  r.headers.set('cache-control', 'no-cache, no-transform');
  return r;
});

// ---- Settings ----
const strs = z.array(z.string().max(120)).max(5000),
  Cfg = z
    .object({
      name: z.string().max(80),
      email: z.string().max(200),
      biz: z.string().max(80),
      cur: Str,
      tz: Str,
      sign: z.string().max(300),
      ban: z.string().max(2000),
      day: z.coerce
        .number()
        .int()
        .min(1, 'The daily limit must be at least 1.')
        .max(2000, 'More than 2,000 emails a day will get your address blocked.'),
      warm: z.boolean(),
      track: z.boolean(),
      unsub: z.string().max(300),
      never: z.string().max(200000),
      hook: z.string().max(500),
      idle: z.enum(['1 hour', '1 day', '1 week']),
      keep: z.enum(['Never', 'After 1 year', 'After 2 years']),
    })
    .partial();
const Mine = z
  .object({
    gone: strs,
    watch: strs,
    alerts: z.record(z.string(), z.boolean()),
    icp: z.object({ ind: strs, city: strs, level: strs }),
    ideal: z.string().max(300),
    mgoal: z.number().int().min(5).max(10000),
  })
  .partial();
const Patch = Mine.extend({
  sell: z.string().max(500),
  goal: z.number(),
  onboarded: z.boolean(),
  tone: z.enum(['Friendly', 'Formal', 'Short']),
  example: z.string().max(500),
  topup: z.boolean(),
  cap: z.string().regex(/^\d+$/),
  mx: z.record(z.string(), z.array(z.number())),
  evs: strs,
  cfg: Cfg,
}).partial();
app.put('/api/app/settings', async (c) => {
  const b = await body(c, Patch),
    ws = c.get('ws'),
    u = c.get('user'),
    { cfg, ...rest } = b,
    { name, email, biz, ...shared } = cfg || {};
  if (name !== undefined) {
    run('UPDATE users SET name=? WHERE id=?', name, u.id);
    run('UPDATE members SET name=? WHERE ws=? AND user=?', name.trim() || u.email, ws, u.id);
  }
  if (email !== undefined) run('UPDATE users SET contact=? WHERE id=?', email, u.id);
  const own = Object.keys(rest).some((k) => !(k in Mine.shape)) || biz !== undefined || Object.keys(shared).length > 0;
  if (Object.keys(rest).length || own) {
    if (c.get('role') === 'Viewer') fail('You can look, but not change anything. Ask the owner for more access.', 403);
    if (own && c.get('role') !== 'Owner') fail('Only the owner can change this.', 403);
  }
  if (rest.topup && !get('SELECT pay_auth FROM workspaces WHERE id=?', ws)!.pay_auth)
    fail('Buy credits once first, so there is a card to use.');
  patchSettings(ws, (s) => {
    Object.assign(s, rest);
    Object.assign(s.cfg, shared);
    if (biz !== undefined) s.biz = biz;
  });
  emit(ws, ['settings', 'team']);
  return c.json({ ok: true });
});

// ---- Finding leads ----
const F = z.record(z.string(), z.object({ in: strs, out: strs }));
/** What was found, kept so a search can be opened again without paying a source twice. */
const KEPT = 50;
const remember = (
  ws: string,
  user: string,
  x: { type: string; name: string; asked: Row; ids: string[]; total: number; from: string },
) => {
  const fid = id('f');
  tx(() => {
    // The same search again takes the place of the older one.
    run('DELETE FROM finds WHERE ws=? AND type=? AND asked=?', ws, x.type, JSON.stringify(x.asked));
    insert('finds', {
      id: fid,
      ws,
      user,
      type: x.type,
      name: x.name,
      asked: JSON.stringify(x.asked),
      ids: JSON.stringify(x.ids),
      total: x.total,
      source: x.from,
      at: clock.now(),
    });
    run(
      'DELETE FROM finds WHERE ws=? AND id NOT IN (SELECT id FROM finds WHERE ws=? ORDER BY at DESC,rowid DESC LIMIT ?)',
      ws,
      ws,
      KEPT,
    );
  });
  emit(ws, ['finds', 'catalog']);
  return fid;
};
const found = (r: Row) => ({
  id: r.id,
  type: r.type,
  name: r.name,
  ...JSON.parse(r.asked),
  ids: JSON.parse(r.ids) as string[],
  total: r.total,
  from: r.source,
});
app.post('/api/app/find', member, async (c) => {
  const b = await body(
      c,
      z.object({
        type: z.enum(['ppl', 'cmp', 'biz', 'soc']),
        f: F,
        word: z.string().max(80).default(''),
        site: z.string().max(120).default(''),
        /** A search to continue with the next page. */
        more: z.string().max(40).optional(),
      }),
    ),
    ws = c.get('ws'),
    user = c.get('user'),
    asked = { f: b.f, word: b.word, site: b.site },
    paid = paidSearch(b.type),
    old = b.more && get('SELECT * FROM finds WHERE id=? AND ws=?', b.more, ws),
    // Asked a few minutes ago: the answer is still the same.
    same =
      !b.more &&
      get('SELECT * FROM finds WHERE ws=? AND type=? AND asked=? AND at>?', ws, b.type, JSON.stringify(asked), clock.now() - 6e5);
  if (same) return c.json({ ...found(same), again: true });
  limit('find:' + ws, 60, 36e5);
  if (!sources()[b.type]) fail('This kind of search is not switched on yet.');
  const has = get('SELECT credits FROM workspaces WHERE id=?', ws)!.credits as number;
  if (paid && !has) throw new NoCredits(1);
  const seen: string[] = old ? JSON.parse(old.ids) : [];
  let r: Looked;
  try {
    r = await findLive(ws, b.type, b.f, { word: b.word, site: b.site, skip: seen.length, most: has });
  } catch (e) {
    console.error('Search:', (e as Error).message);
    return fail('The search did not get an answer. Nothing was charged. Try again in a minute.', 502);
  }
  let used = 0;
  if (paid && r.fresh.length)
    tx(() => {
      spend(ws, (used = r.fresh.length * PRICE.email), {
        kind: 'find',
        what: 'Found ' + plural(r.fresh.length, 'person').replace('persons', 'people') + ' with their email',
        place: 'Search',
        user: user.id,
      });
      r.fresh.forEach((p) => run('INSERT OR IGNORE INTO reveals(ws,prospect,kind) VALUES(?,?,?)', ws, p, 'email'));
    });
  const ids = [...new Set([...seen, ...r.ids])],
    fid = remember(ws, user.id, {
      type: b.type,
      name: r.name,
      asked,
      ids,
      total: r.ids.length ? r.total : ids.length,
      from: r.from,
    }),
    row = get('SELECT * FROM finds WHERE id=?', fid)!;
  return c.json({ ...found(row), used, ...(used ? { now: slices(ws, user, ['reveals', 'credits']) } : {}) });
});
app.get('/api/app/finds/:id', (c) =>
  c.json(
    found(
      (get('SELECT * FROM finds WHERE id=? AND ws=?', c.req.param('id'), c.get('ws')) ||
        fail('This search is gone.', 404)) as Row,
    ),
  ),
);
app.delete('/api/app/finds', member, (c) => {
  run('DELETE FROM finds WHERE ws=?', c.get('ws'));
  emit(c.get('ws'), ['finds']);
  return c.json({ ok: true });
});
app.post('/api/app/scan', member, async (c) => {
  const b = await body(c, z.object({ urls: Str })),
    ws = c.get('ws');
  limit('scan:' + ws, 40, 36e5);
  const r = await scan(ws, b.urls);
  if (!r.name) fail('Type at least one web address, for example cedarhomes.com.');
  const fid = remember(ws, c.get('user').id, {
    type: 'web',
    name: r.name,
    asked: { f: {}, word: '', site: '', urls: b.urls.slice(0, 2000) },
    ids: r.ids,
    total: r.ids.length,
    from: 'their websites',
  });
  return c.json(found(get('SELECT * FROM finds WHERE id=?', fid)!));
});
const word = {
  email: ['email address', 'es', 'Showed '],
  phone: ['phone number', 's', 'Showed '],
  research: ['lead', 's', 'Researched '],
} as const;
/** Shows contact details or researches leads. Pays only for the ones that worked, and never twice for the same one. */
app.post('/api/app/pay', member, async (c) => {
  const b = await body(c, z.object({ k: z.enum(['email', 'phone', 'research']), ids: Ids })),
    ws = c.get('ws'),
    user = c.get('user').id,
    k = b.k,
    charge = (n: number) =>
      spend(ws, n * PRICE[k], {
        kind: k,
        what: word[k][2] + n + ' ' + word[k][0] + (n > 1 ? word[k][1] : ''),
        place: 'Search',
        user,
      });
  const have = (p: string) =>
      k === 'research'
        ? get('SELECT 1 FROM research WHERE ws=? AND prospect=?', ws, p)
        : get('SELECT 1 FROM reveals WHERE ws=? AND prospect=? AND kind=?', ws, p, k),
    todo = [...new Set(b.ids)].filter((p) => prospect(ws, p) && !have(p)),
    credits = get('SELECT credits FROM workspaces WHERE id=?', ws)!.credits;
  if (todo.length * PRICE[k] > credits) throw new NoCredits(todo.length * PRICE[k] - credits);
  const ok: string[] = [],
    miss: string[] = [];
  const q = [...todo];
  let stop: unknown = null;
  if (k === 'research') {
    const notes: string[] = [];
    await together(
      Array.from({ length: 5 }, () => async () => {
        for (let p = q.shift(); p && !stop; p = q.shift())
          try {
            await researchLead(ws, prospect(ws, p)!, '', () => {
              notes.push(p!);
            });
            ok.push(p);
          } catch (e) {
            stop = e;
          }
      }),
    );
    if (notes.length)
      try {
        charge(notes.length);
      } catch (e) {
        notes.forEach((p) => run('DELETE FROM research WHERE ws=? AND prospect=?', ws, p));
        throw e;
      }
    if (!notes.length && stop) throw stop;
  } else {
    await together(
      Array.from({ length: 5 }, () => async () => {
        for (let p = q.shift(); p; p = q.shift())
          if (await lookup(prospect(ws, p)!, k).catch(() => null)) ok.push(p);
          else miss.push(p);
      }),
    );
    if (miss.length) {
      miss.forEach((p) => run("UPDATE prospects SET data=json_remove(data,'$.hasEmail') WHERE id=? AND ws=?", p, ws));
      emit(ws, ['catalog']);
    }
    if (ok.length)
      tx(() => {
        const fresh = ok.filter((p) => !have(p));
        if (fresh.length) charge(fresh.length);
        fresh.forEach((p) => insert('reveals', { ws, prospect: p, kind: k }));
      });
  }
  emit(ws, ['reveals']);
  return c.json({
    used: ok.length * PRICE[k],
    missed: todo.length - ok.length,
    ...slices(ws, c.get('user'), ['reveals', 'credits']),
  });
});
app.post('/api/app/searches', member, async (c) => {
  const b = await body(
      c,
      z.object({
        name: z.string().trim().min(1).max(120),
        type: z.string().refine((t) => !!TYPES[t]),
        f: F,
        word: z.string().max(80).default(''),
        site: z.string().max(120).default(''),
      }),
    ),
    ws = c.get('ws');
  insert('searches', {
    id: id('s'),
    ws,
    name: b.name,
    type: b.type,
    f: JSON.stringify(b.f),
    word: b.word || null,
    site: b.site || null,
    alert: 1,
    checked: clock.now(),
    created: clock.now(),
  });
  emit(ws, ['searches']);
  return c.json({ ok: true });
});
app.patch('/api/app/searches/:id', member, async (c) => {
  const b = await body(c, z.object({ alert: z.boolean() }));
  run('UPDATE searches SET alert=?, checked=? WHERE id=? AND ws=?', b.alert ? 1 : 0, clock.now(), c.req.param('id'), c.get('ws'));
  emit(c.get('ws'), ['searches']);
  return c.json({ ok: true });
});

// ---- Saved leads ----
app.post('/api/app/leads', member, async (c) => {
  const b = await body(c, z.object({ ids: Ids, list: z.string().trim().min(1).max(80) })),
    ws = c.get('ws'),
    n = saveLeads(ws, b.ids, b.list).length;
  return c.json({ n });
});
app.patch('/api/app/leads', member, async (c) => {
  const b = await body(
      c,
      z.object({
        ids: Ids,
        status: z.enum(Object.keys(ST) as [string, ...string[]]).optional(),
        note: Str.optional(),
        list: z.string().trim().min(1).max(80).optional(),
        optIn: z.boolean().optional(),
      }),
    ),
    ws = c.get('ws');
  for (const p of b.ids) {
    if (!lead(ws, p)) continue;
    if (b.status) setStatus(ws, p, b.status);
    if (b.note !== undefined) run('UPDATE leads SET note=? WHERE ws=? AND prospect=?', b.note, ws, p);
    if (b.list) run('UPDATE leads SET list=? WHERE ws=? AND prospect=?', b.list, ws, p);
    if (b.optIn !== undefined) run('UPDATE leads SET opt_in=? WHERE ws=? AND prospect=?', b.optIn ? 1 : 0, ws, p);
  }
  emit(ws, ['leads']);
  return c.json({ ok: true });
});
app.delete('/api/app/leads', member, async (c) => {
  const b = await body(c, z.object({ ids: Ids })),
    ws = c.get('ws');
  tx(() =>
    b.ids.forEach((p) => {
      run('DELETE FROM leads WHERE ws=? AND prospect=?', ws, p);
      run('DELETE FROM events WHERE ws=? AND prospect=?', ws, p);
      run(
        "UPDATE runs SET status='stopped', res='Lead removed', wake=NULL WHERE ws=? AND prospect=? AND status IN ('active','waiting')",
        ws,
        p,
      );
    }),
  );
  emit(ws, ['leads', 'autos']);
  return c.json({ ok: true });
});
app.post('/api/app/leads/send', member, async (c) => {
  const b = await body(c, z.object({ ids: Ids, auto: z.string() })),
    ws = c.get('ws'),
    a = auto(b.auto);
  if (!a || a.ws !== ws) fail('That automation no longer exists.', 404);
  if (!a!.graph.nodes.length) fail('That automation is still empty.');
  const n = enroll(
    a!,
    b.ids.filter((p) => lead(ws, p)),
  );
  return c.json({ n, on: !!a!.live });
});
/** Quotes a cell, and stops spreadsheets from running it as a formula. */
const cell = (v: unknown) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t]/.test(s) && !/^\+?[\d\s()-]+$/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export const csv = (rows: unknown[][]) => '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
const HEAD = [
  'Name',
  'Title',
  'Company',
  'Type',
  'Industry',
  'City',
  'Website',
  'Email',
  'Phone',
  'Signal',
  'List',
  'Status',
  'AI note',
  'Your note',
];
function leadCells(ws: string, p: string) {
  const r = prospect(ws, p);
  if (!r) return null;
  const l = lead(ws, p),
    sh = (k: string) => (get('SELECT 1 FROM reveals WHERE ws=? AND prospect=? AND kind=?', ws, p, k) ? r[k] : '');
  return [
    r.name,
    r.title,
    r.comp,
    TYPES[r.ty]?.name,
    r.ind,
    r.city,
    r.url || (r.ty === 'web' ? r.site : ''),
    sh('email'),
    sh('phone'),
    r.sig,
    l?.list,
    l?.status,
    get('SELECT text FROM research WHERE ws=? AND prospect=?', ws, p)?.text,
    l?.note,
  ];
}
app.post('/api/app/csv', async (c) => {
  const b = await body(c, z.object({ ids: Ids }));
  return c.body(csv([HEAD, ...(b.ids.map((p) => leadCells(c.get('ws'), p)).filter(Boolean) as unknown[][])]), 200, {
    'content-type': 'text/csv; charset=utf-8',
    'content-disposition': 'attachment; filename="leads.csv"',
  });
});
app.get('/api/app/export.zip', owner, (c) => {
  const ws = c.get('ws'),
    d = (t: number | null) => (t ? new Date(t).toISOString() : ''),
    q = (sql: string) => all(sql, ws),
    f = (rows: unknown[][]) => strToU8(csv(rows)),
    names = new Map(all('SELECT id,name FROM autos WHERE ws=?', ws).map((a) => [a.id, a.name]));
  const zip = zipSync({
    'leads.csv': f([HEAD, ...q('SELECT prospect FROM leads WHERE ws=? ORDER BY created').map((l) => leadCells(ws, l.prospect)!)]),
    'messages.csv': f([
      ['When', 'Who', 'Channel', 'From', 'Message'],
      ...q('SELECT m.*,c.who,c.ch FROM msgs m JOIN convs c ON c.id=m.conv WHERE c.ws=? ORDER BY m.at').map((m) => [
        d(m.at),
        m.who,
        m.ch,
        m.side ? (m.side === 2 ? 'You' : 'Automation') : m.who,
        m.text,
      ]),
    ]),
    'deals.csv': f([
      ['Name', 'Value', 'Stage', 'Next step', 'Last change'],
      ...q('SELECT * FROM deals WHERE ws=? ORDER BY created').map((x) => [x.name, x.val, x.stage, x.next, d(x.touched)]),
    ]),
    'tasks.csv': f([
      ['Kind', 'Who', 'What', 'Details', 'Due', 'Done'],
      ...q('SELECT * FROM tasks WHERE ws=? ORDER BY created').map((x) => [x.kind, x.who, x.what, x.text, d(x.due), d(x.done)]),
    ]),
    'credits.csv': f([
      ['When', 'What', 'Where', 'Credits', 'Automation'],
      ...q('SELECT * FROM ledger WHERE ws=? ORDER BY at').map((x) => [d(x.at), x.what, x.place, x.n, names.get(x.auto) || '']),
    ]),
    'automations.json': strToU8(
      JSON.stringify(
        q('SELECT * FROM autos WHERE ws=?').map((a) => ({
          name: a.name,
          on: !!a.live,
          blocks: JSON.parse(a.nodes),
          links: JSON.parse(a.edges),
          rules: JSON.parse(a.rules),
        })),
        null,
        2,
      ),
    ),
  });
  return c.body(zip as Uint8Array<ArrayBuffer>, 200, {
    'content-type': 'application/zip',
    'content-disposition': 'attachment; filename="leadyard-export.zip"',
  });
});

// ---- Import a list ----
/**
 * Turns pasted lines into leads. Free.
 * A line with an email address or a phone number is the customer's own contact: it is kept as given and never charged.
 * A web address is opened and read. Everything else is looked up among the leads we already have.
 */
app.post('/api/app/import/check', member, async (c) => {
  const b = await body(c, z.object({ lines: z.array(z.string().max(2000)).max(MAXROWS + 1) })),
    ws = c.get('ws');
  limit('import:' + ws, 60, 36e5);
  const given = readRows(b.lines),
    s = settings(ws),
    pool = all(
      "SELECT id FROM prospects WHERE ty IN ('ppl','cmp','biz') AND (ws=? OR (ws IS NULL AND ?)) ORDER BY CASE ty WHEN 'ppl' THEN 0 WHEN 'cmp' THEN 1 ELSE 2 END, rowid",
      ws,
      s.samples && env.sampleLeads ? 1 : 0,
    ).map((x) => prospect(ws, x.id)!);
  let sites = 0;
  const rows = await together(
    given.map((g) => async () => {
      if (g.email || g.phone) return { given: g.line, id: ownContact(ws, g), own: true };
      const nm = g.name.toLowerCase(),
        co = g.comp.toLowerCase(),
        host = g.site
          .toLowerCase()
          .replace(/^https?:\/\//, '')
          .replace(/^www\./, '')
          .split('/')[0],
        dom = slug((nm || host).split('.')[0]);
      let r =
        (nm && pool.find((x) => x.name.toLowerCase() === nm && (!co || !x.comp || x.comp.toLowerCase().includes(co)))) ||
        (nm && pool.find((x) => x.name.toLowerCase() === nm)) ||
        (dom && pool.find((x) => x.ty === 'cmp' && slug(x.name) === dom));
      if (!r && host && !host.endsWith('.example') && sites++ < 50) {
        const w = await readSite(host);
        if (w.ok) {
          const found = contactsIn(w.html),
            title =
              w.html
                .match(/<title[^>]*>([^<]{2,120})/i)?.[1]
                .split(/\s[|–—-]\s/)[0]
                .trim() || host;
          const ext = 'site:' + host;
          upsert(ws, [
            {
              ty: 'cmp',
              ext,
              name: title.slice(0, 60),
              email: found.emails[0],
              phone: found.phones[0],
              url: w.url,
              source: 'website',
              sig: w.hiring ? 'Hiring' : undefined,
              data: {
                ind: 'Not known',
                size: 'Not known',
                city: '',
                tk: '',
                tech: [],
                grow: '',
                facts: siteFacts(w),
                about: pageText(w.html).slice(0, 300),
              },
            },
          ]);
          const p = get('SELECT id FROM prospects WHERE ws=? AND ext=?', ws, ext);
          if (p) r = prospect(ws, p.id)!;
        }
      }
      return { given: g.line, id: r ? r.id : null, own: false };
    }),
  );
  if (rows.some((x) => x.id)) emit(ws, ['catalog']);
  return c.json({ rows, ...(rows.some((x) => x.own) ? slices(ws, c.get('user'), ['reveals']) : {}) });
});
/** Keeps a contact the customer brought. They already have the details, so they can see them at once. */
function ownContact(ws: string, g: Given): string | null {
  const ext = 'own:' + (g.email || g.phone.replace(/\D/g, '')),
    name = g.name || g.comp || g.email.split('@')[0] || g.phone,
    known = get('SELECT 1 FROM prospects WHERE ws=? AND ext=?', ws, ext),
    blank = { title: '', comp: '', ind: '', size: '', city: '', level: '', dept: '', tech: [], time: '', check: '' },
    facts = Object.entries({ title: g.title, comp: g.comp, city: g.city }).filter((x) => x[1]);
  upsert(ws, [
    {
      ty: 'ppl',
      ext,
      name: name.slice(0, 120),
      email: g.email || undefined,
      phone: g.phone || undefined,
      url: g.site ? (/^https?:/.test(g.site) ? g.site : 'https://' + g.site) : undefined,
      source: 'import',
      data: { ...(known ? {} : blank), ...Object.fromEntries(facts) },
    },
  ]);
  const p = get('SELECT id,email,phone FROM prospects WHERE ws=? AND ext=?', ws, ext);
  if (!p) return null;
  for (const k of ['email', 'phone']) if (p[k]) run('INSERT OR IGNORE INTO reveals(ws,prospect,kind) VALUES(?,?,?)', ws, p.id, k);
  return p.id;
}
app.post('/api/app/import/fill', member, async (c) => {
  const b = await body(c, z.object({ ids: Ids, rows: z.number().int().max(1000), name: z.string().max(120) })),
    ws = c.get('ws'),
    mine = [...new Set(b.ids)].filter((p) => prospect(ws, p)),
    // Contacts the customer brought are theirs already, so they cost nothing.
    ids = mine.filter((p) => !get("SELECT 1 FROM prospects WHERE id=? AND source='import'", p));
  tx(() => {
    spend(ws, ids.length * PRICE.enrich, {
      kind: 'enrich',
      what: 'Filled in ' + plural(ids.length, 'row'),
      place: 'Import a list',
      user: c.get('user').id,
    });
    ids.forEach((p) =>
      ['email', 'phone'].forEach((k) => run('INSERT OR IGNORE INTO reveals(ws,prospect,kind) VALUES(?,?,?)', ws, p, k)),
    );
    insert('imports', {
      id: id('i'),
      ws,
      name: b.name.trim() || 'Pasted list',
      rows: b.rows,
      filled: mine.length,
      credits: ids.length * PRICE.enrich,
      at: clock.now(),
    });
  });
  await together(ids.map((p) => () => lookup(prospect(ws, p)!, 'email').catch(() => null)));
  emit(ws, ['reveals', 'imports']);
  return c.json({ used: ids.length * PRICE.enrich, ...slices(ws, c.get('user'), ['reveals', 'credits', 'imports']) });
});

// ---- Inbox ----
const conv = (ws: string, cid: string) =>
  get('SELECT * FROM convs WHERE id=? AND ws=?', cid, ws) || fail('That conversation no longer exists.', 404);
app.post('/api/app/convs/:id/send', member, async (c) => {
  const b = await body(c, z.object({ text: z.string().trim().min(1, 'Write something first.').max(20000) })),
    ws = c.get('ws'),
    v = conv(ws, c.req.param('id'));
  const r = await send(ws, { ch: v.ch, conv: v.id, prospect: v.prospect, text: b.text, side: 2, user: c.get('user').id });
  return c.json({ status: r.status, ...slices(ws, c.get('user'), ['convs']) });
});
app.post('/api/app/convs/:id/book', member, async (c) => {
  const ws = c.get('ws'),
    v = conv(ws, c.req.param('id')),
    slots = await freeSlots(ws, '30 minutes');
  if (!slots.length) fail('No free time in your calendar for the next days.');
  const r = await send(ws, {
    ch: v.ch,
    conv: v.id,
    prospect: v.prospect,
    text: offerText(slots, tzOf(ws)),
    side: 2,
    user: c.get('user').id,
  });
  run('UPDATE convs SET offer=? WHERE id=?', JSON.stringify({ slots, len: '30 minutes' }), v.id);
  return c.json({ status: r.status, ...slices(ws, c.get('user'), ['convs']) });
});
app.post('/api/app/shorten', member, async (c) => {
  const b = await body(c, z.object({ text: Str }));
  limit('ai:' + c.get('ws'), 120, 36e5);
  return c.json({ text: await shorten(settings(c.get('ws')), c.get('user').name, b.text) });
});

// ---- To do ----
app.post('/api/app/tasks', member, async (c) => {
  const b = await body(
    c,
    z.object({
      kind: z.enum(['Call', 'Email', 'WhatsApp']),
      who: z.string().min(1).max(200),
      what: z.string().min(1).max(300),
      text: Str,
      prospect: z.string().nullish(),
    }),
  );
  addTask(c.get('ws'), b);
  return c.json({ ok: true });
});
app.post('/api/app/tasks/:id/:what{finish|skip}', member, async (c) => {
  const ws = c.get('ws'),
    t =
      get('SELECT * FROM tasks WHERE id=? AND ws=? AND done IS NULL', c.req.param('id'), ws) ||
      fail('That task is already done.', 404),
    b = await body(c, z.object({ text: Str.optional() })),
    text = b.text ?? t.text;
  let status = '';
  if (c.req.param('what') === 'skip') {
    run('UPDATE tasks SET due=?, told=0, text=? WHERE id=?', at(clock.now(), tzOf(ws), 8, 0, 1), text, t.id);
    emit(ws, ['tasks']);
    return c.json({ ok: true });
  }
  if (t.kind === 'Approve' && t.run) {
    const r = get('SELECT status FROM runs WHERE id=?', t.run),
      a = auto(t.auto);
    if (r?.status === 'waiting' && a && !a.live) fail('Turn “' + a.name + '” on first, then approve this.');
    run('UPDATE tasks SET done=?, text=? WHERE id=?', clock.now(), text, t.id);
    if (r?.status === 'waiting') later('Approve', () => approve(t.run, text));
    status = r?.status === 'waiting' ? 'approved' : 'stopped';
  } else if (t.kind === 'Email' || t.kind === 'WhatsApp' || (t.kind === 'Approve' && t.prospect))
    status = (
      await send(ws, {
        ch: t.kind === 'WhatsApp' ? 'WhatsApp' : 'Email',
        prospect: t.prospect,
        text,
        side: 2,
        user: c.get('user').id,
        place: 'To do',
      })
    ).status;
  run('UPDATE tasks SET done=?, text=? WHERE id=?', clock.now(), text, t.id);
  emit(ws, ['tasks']);
  return c.json({ status });
});

// ---- Deals ----
app.post('/api/app/deals', member, async (c) => {
  const b = await body(
    c,
    z.object({
      name: z.string().trim().min(1).max(200),
      prospect: z.string().nullish(),
      next: z.string().max(200),
      val: z.number().int().min(0).max(1e13).optional(),
    }),
  );
  if (!addDeal(c.get('ws'), b.name, b.prospect || null, 'Interested', b.next, b.val))
    fail('There is already an open deal for ' + b.name + '.', 409);
  return c.json({ ok: true });
});
app.patch('/api/app/deals/:id', member, async (c) => {
  const b = await body(
      c,
      z.object({ stage: z.enum(STAGE as [string, ...string[]]).optional(), val: z.number().int().min(0).max(1e13).optional() }),
    ),
    ws = c.get('ws'),
    d = get('SELECT * FROM deals WHERE id=? AND ws=?', c.req.param('id'), ws) || fail('That deal no longer exists.', 404);
  if (b.val !== undefined) run('UPDATE deals SET val=?, touched=? WHERE id=?', b.val, clock.now(), d.id);
  if (b.stage && b.stage !== d.stage) {
    run(
      'UPDATE deals SET stage=?, next=?, touched=? WHERE id=?',
      b.stage,
      'Moved to ' + b.stage.toLowerCase(),
      clock.now(),
      d.id,
    );
    if (b.stage === 'Won') {
      hooks.event(ws, 'Deal won', { name: d.name, value: d.val });
      if (d.prospect) setStatus(ws, d.prospect, 'Customer', true);
    }
    if (b.stage === 'Meeting' && d.prospect) setStatus(ws, d.prospect, 'Meeting', true);
  }
  emit(ws, ['deals']);
  return c.json({ ok: true });
});

// ---- Automations ----
const Node = z.object({
    id: z.string().max(60),
    k: z.string().refine((k) => !!K[k]),
    x: z.number(),
    y: z.number(),
    v: z.record(z.string(), z.any()),
  }),
  Edge = z.object({ a: z.string(), p: z.union([z.string(), z.number()]), b: z.string() }),
  Graph = z.object({ nodes: z.array(Node).max(200), edges: z.array(Edge).max(400) });
const Rules = z
  .object({
    from: z.string().regex(/^\d\d:\d\d$/),
    to: z.string().regex(/^\d\d:\d\d$/),
    cap: z.string().regex(/^\d+$/),
    stop: z.boolean(),
    budget: z.string().regex(/^\d+$/),
    wk: z.boolean(),
  })
  .partial();
const mine = (ws: string, aid: string) => {
  const a = auto(aid);
  return a && a.ws === ws ? a : fail('That automation no longer exists.', 404);
};
app.post('/api/app/autos', member, async (c) => {
  const b = await body(
      c,
      Graph.extend({ id: z.string().regex(/^a_[\w-]{8,40}$/), name: z.string().max(200), rules: Rules.optional() }),
    ),
    ws = c.get('ws');
  if (!validGraph(b)) fail('That automation has a loop or a broken link.');
  insert('autos', {
    id: b.id,
    ws,
    name: b.name,
    live: 0,
    nodes: JSON.stringify(b.nodes),
    edges: JSON.stringify(b.edges),
    rules: JSON.stringify(b.rules || {}),
    tick_at: clock.now(),
    created: clock.now(),
  });
  emit(ws, ['autos']);
  return c.json({ ok: true });
});
/** Moves leads that were waiting at a deleted block to the next one that still exists. */
function rehome(a: { id: string; graph: GraphT }, now: GraphT) {
  const has = new Set(now.nodes.map((n) => n.id)),
    first = now.nodes.find((n) => K[n.k].g === 0),
    start = first && now.edges.find((e) => e.a === first.id)?.b;
  for (const r of all("SELECT id,node,started FROM runs WHERE auto=? AND status IN ('active','waiting')", a.id)) {
    if (has.has(r.node)) continue;
    let n: string | undefined = r.node;
    for (let i = 0; n && !has.has(n) && i < 200; i++) n = a.graph.edges.find((e) => e.a === n)?.b;
    n ||= r.started ? undefined : start;
    if (n) run('UPDATE runs SET node=?, wake=COALESCE(wake,?) WHERE id=?', n, clock.now(), r.id);
  }
}
app.put('/api/app/autos/:id', member, async (c) => {
  const b = await body(c, Graph.extend({ name: z.string().max(200), rules: Rules })),
    ws = c.get('ws'),
    a = mine(ws, c.req.param('id'));
  if (!validGraph(b)) fail('That automation has a loop or a broken link.');
  run(
    'UPDATE autos SET name=?,nodes=?,edges=?,rules=? WHERE id=?',
    b.name,
    JSON.stringify(b.nodes),
    JSON.stringify(b.edges),
    JSON.stringify(b.rules),
    a.id,
  );
  rehome(a, b);
  const left = problems(auto(a.id)!),
    every = (g: { nodes: Row[] }) => g.nodes.find((n) => n.k === 'tTime')?.v.every;
  if (a.live && every(b) !== every(a.graph) && !left.length) setLive(auto(a.id)!, true);
  emit(ws, ['autos']);
  return c.json({ ok: true });
});
app.delete('/api/app/autos/:id', member, (c) => {
  const ws = c.get('ws');
  run('DELETE FROM autos WHERE id=? AND ws=?', mine(ws, c.req.param('id')).id, ws);
  emit(ws, ['autos', 'leads']);
  return c.json({ ok: true });
});
app.post('/api/app/autos/:id/live', member, async (c) => {
  const b = await body(c, z.object({ on: z.boolean() })),
    ws = c.get('ws'),
    a = mine(ws, c.req.param('id'));
  try {
    setLive(a, b.on);
  } catch (e) {
    fail((e as Error).message);
  }
  if (b.on)
    run(
      "UPDATE runs SET wake=? WHERE auto=? AND status='waiting' AND wake IS NOT NULL AND res LIKE 'Connect %'",
      clock.now(),
      a.id,
    );
  return c.json({ ok: true });
});
app.get('/api/app/autos/:id/runs', (c) => {
  const a = mine(c.get('ws'), c.req.param('id')),
    rs = all(
      'SELECT r.*,p.name,p.ty FROM runs r LEFT JOIN prospects p ON p.id=r.prospect WHERE r.auto=? AND r.started IS NOT NULL ORDER BY r.updated DESC LIMIT 10',
      a.id,
    );
  return c.json({
    runs: rs.map((r) => {
      const n = a.graph.nodes.find((x) => x.id === r.node),
        open = ['active', 'waiting'].includes(r.status);
      return {
        name: r.name || 'Schedule',
        at: r.updated,
        step: open && n ? K[n.k].name : 'Finished',
        res: open ? r.res || (r.status === 'waiting' ? 'Waiting' : 'In progress') : r.res || 'Finished',
        c: r.credits,
      };
    }),
  });
});
app.post('/api/app/autos/:id/rewrite', member, async (c) => {
  const b = await body(c, z.object({ k: z.enum(['email', 'wa', 'tt', 'ig', 'aiw']), msg: Str })),
    ws = c.get('ws'),
    a = mine(ws, c.req.param('id')),
    left = get('SELECT credits FROM workspaces WHERE id=?', ws)!.credits;
  if (!left) throw new NoCredits(1);
  const msg = await rewrite(settings(ws), ownerName(ws), b.k, b.msg);
  spend(ws, 1, { kind: 'ai', what: 'AI rewrote a message', place: a.name, user: c.get('user').id });
  return c.json({ msg, used: 1 });
});
app.post('/api/app/assist', member, async (c) => {
  const b = await body(c, z.object({ graph: Graph, text: z.string().min(1).max(4000) }));
  limit('ai:' + c.get('ws'), 120, 36e5);
  return c.json((await assist(b.graph, b.text)) || { reply: '' });
});

// ---- Team, keys, connections ----
app.post('/api/app/team', owner, async (c) => {
  const b = await body(
      c,
      z.object({ email: z.string().trim().toLowerCase().pipe(z.email('That email address does not look right.')) }),
    ),
    ws = c.get('ws');
  limit('team:' + ws, 30, 36e5);
  if (get('SELECT 1 FROM members WHERE ws=? AND email=?', ws, b.email)) fail('They are already on your team.', 409);
  const plan = planOf(ws);
  if (get('SELECT COUNT(*) n FROM members WHERE ws=?', ws)!.n >= plan.people)
    fail(
      `The ${plan.name} plan is for ${plan.people === 1 ? '1 person' : plan.people + ' people'}. Change your plan to add more.`,
      403,
    );
  const mid = id('m');
  insert('members', {
    id: mid,
    ws,
    user: null,
    email: b.email,
    name: nameOf(b.email),
    role: 'Member',
    cap: '200',
    created: clock.now(),
  });
  const link = await invite(ws, c.get('user').name, mid, b.email);
  emit(ws, ['team']);
  return c.json({ link });
});
const mate = (ws: string, mid: string) => {
  const m = get('SELECT * FROM members WHERE id=? AND ws=?', mid, ws) || fail('They are no longer on your team.', 404),
    first = get("SELECT id FROM members WHERE ws=? AND role='Owner' ORDER BY created,rowid", ws);
  if (first?.id === m.id) fail('The first owner cannot be changed or removed.');
  return m;
};
app.patch('/api/app/team/:id', owner, async (c) => {
  const b = await body(
      c,
      z.object({
        role: z.enum(['Owner', 'Member', 'Viewer']).optional(),
        cap: z.enum(['200', '500', '1000', 'No limit']).optional(),
      }),
    ),
    m = mate(c.get('ws'), c.req.param('id'));
  run('UPDATE members SET role=?, cap=? WHERE id=?', b.role || m.role, b.cap || m.cap, m.id);
  emit(m.ws, ['team', 'me']);
  return c.json({ ok: true });
});
app.delete('/api/app/team/:id', owner, (c) => {
  const m = mate(c.get('ws'), c.req.param('id'));
  run('DELETE FROM members WHERE id=?', m.id);
  if (m.user) run('DELETE FROM sessions WHERE user=? AND ws=?', m.user, m.ws);
  emit(m.ws, ['team']);
  return c.json({ ok: true });
});
const needApi = (ws: string) => {
  if (!planOf(ws).api) fail('The API and webhooks are part of the Agency plan. Change your plan to use them.', 403);
};
app.post('/api/app/keys', owner, (c) => {
  needApi(c.get('ws'));
  const ws = c.get('ws'),
    n = get('SELECT COUNT(*) n FROM api_keys WHERE ws=?', ws)!.n,
    key = 'ly_live_' + token(24);
  insert('api_keys', {
    id: id('k'),
    ws,
    name: 'Key ' + (n + 1),
    hash: sha(key),
    mask: 'ly_live_••••••••' + key.slice(-4),
    created: clock.now(),
  });
  emit(ws, ['keys']);
  return c.json({ key });
});
app.delete('/api/app/keys/:id', owner, (c) => {
  run('DELETE FROM api_keys WHERE id=? AND ws=?', c.req.param('id'), c.get('ws'));
  emit(c.get('ws'), ['keys']);
  return c.json({ ok: true });
});
app.post('/api/app/hook/ping', owner, async (c) => {
  const s = settings(c.get('ws')),
    url = s.cfg.hook.trim();
  if (!url) fail('Add an address first');
  needApi(c.get('ws'));
  limit('ping:' + c.get('ws'), 20, 36e5);
  const b = JSON.stringify({ event: 'Test', at: new Date().toISOString(), data: { message: 'Hello from Leadyard' } });
  try {
    return c.json({ status: await post(url, b, { 'x-leadyard-signature': sign(s.cfg.hookSecret, b) }) });
  } catch (e) {
    return fail(url + ' did not answer: ' + (e as Error).message, 502);
  }
});
const Appid = z.enum(APPS.map((a) => a[0]) as [string, ...string[]]);
app.post('/api/app/conns/:app', owner, async (c) => {
  const ws = c.get('ws'),
    a = Appid.parse(c.req.param('app')),
    b = await body(
      c,
      z.object({ mode: z.enum(['test', 'live']), config: z.record(z.string(), z.string().max(4000)).optional() }),
    );
  limit('conn:' + ws, 40, 36e5);
  if (b.mode === 'test') {
    if (!env.testMode) fail('Test mode is switched off on this server.');
    connect(ws, a, 'test', 'Test mode', {});
  } else
    try {
      await connectLive(ws, a, b.config || {});
    } catch (e) {
      fail((e as Error).message);
    }
  run("UPDATE runs SET wake=? WHERE ws=? AND status='waiting' AND wake IS NOT NULL AND res LIKE 'Connect %'", clock.now(), ws);
  return c.json({ ok: true });
});
app.delete('/api/app/conns/:app', owner, (c) => {
  run('DELETE FROM conns WHERE ws=? AND app=?', c.get('ws'), c.req.param('app'));
  emit(c.get('ws'), ['conn']);
  return c.json({ ok: true });
});

// ---- Credits ----
const Pay = z.enum(CURRENCIES).default('NGN');
app.post('/api/app/credits/buy', owner, async (c) => {
  const b = await body(c, z.object({ n: z.number(), cur: Pay })),
    ws = c.get('ws'),
    n = env.packs.find((x) => x === b.n) || fail('Pick one of the packs.');
  if (providerOf(b.cur)) return c.json({ url: await checkout(ws, c.get('user').id, c.get('user').email, { n }, b.cur) });
  if (!env.testMode) fail(`Paying in ${CUR_NAME[b.cur]} is not open yet.`);
  addCredits(ws, n);
  return c.json({ added: n });
});

app.post('/api/app/plan', owner, async (c) => {
  const b = await body(c, z.object({ plan: z.enum(PLAN_IDS as [PlanId, ...PlanId[]]), cur: Pay })),
    u = c.get('user');
  return c.json(await choose(c.get('ws'), { id: u.id, email: u.email }, b.plan, b.cur));
});

// ---- Test mode: pretend a customer wrote to you ----
app.post('/api/app/test/inbound', member, async (c) => {
  if (!env.testMode) fail('Test mode is switched off on this server.', 404);
  const b = await body(
    c,
    z.object({
      ch: z.enum(['Email', 'WhatsApp', 'TikTok', 'Instagram', 'Phone']),
      addr: z.string().min(1).max(200),
      name: z.string().max(100).optional(),
      text: z.string().min(1).max(4000),
      prospect: z.string().optional(),
    }),
  );
  return c.json({ conv: await receive(c.get('ws'), b) });
});
