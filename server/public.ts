// Addresses that the outside world calls: the public API, website forms, provider webhooks and links in emails.
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { all, clock, get, run } from './db.ts';
import { env, PROD } from './env.ts';
import { hmac, same, sha } from './crypto.ts';
import { ip, limit } from './auth.ts';
import { isRemoved } from './removed.ts';
import { auto, enroll, onReply, trigger } from './engine.ts';
import { newContact, receive, whose } from './inbound.ts';
import { confirm } from './payments.ts';
import { block, emit, lead, log, planOf, prospect, saveLeads, setStatus, settings, track, tzOf, paused } from './workspace.ts';
import { working } from './usage.ts';
import { dayStart } from '../shared/time.ts';
import { SIGK } from '../shared/leads.ts';
import type { Row } from '../shared/leads.ts';

export const pub = new Hono();
export const h = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const page = (title: string, inner: string) =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(title)}</title><style>body{font:16px/1.5 Inter,system-ui,sans-serif;color:#161A22;background:#F5F3FA;margin:0;padding:48px 20px}main{max-width:420px;margin:auto;background:#fff;border:1px solid #DCE0E7;border-radius:12px;padding:28px}h1{font-size:26px;margin:0 0 14px}label{display:block;font-weight:500;margin:0 0 14px}input,textarea{display:block;box-sizing:border-box;width:100%;margin-top:6px;padding:10px 12px;border:1px solid #8B94A5;border-radius:8px;font:inherit}label.c{display:flex;gap:10px;font-weight:400;font-size:14px}label.c input{width:auto;margin:4px 0 0}button{border:0;border-radius:9px;background:#1B1726;color:#fff;font:600 16px Inter,sans-serif;padding:12px 18px;cursor:pointer}</style><main><h1>${h(title)}</h1>${inner}</main></html>`;

// ---- API for the customer's own systems ----
const v1 = new Hono<{ Variables: { ws: string } }>();
v1.use('*', async (c, next) => {
  const k = c.req.header('authorization')?.replace(/^Bearer\s+/i, '') || '',
    r = k.startsWith('ly_live_') && get('SELECT * FROM api_keys WHERE hash=?', sha(k));
  if (!r) {
    limit('v1:' + ip(c), 60, 6e4);
    return c.json({ error: 'This API key is not valid.' }, 401);
  }
  limit('v1:' + r.id, 300, 6e4);
  if (paused(r.ws)) return c.json({ error: 'This Leadyard account is paused.' }, 403);
  if (!planOf(r.ws).api) return c.json({ error: 'The API is part of the Agency plan. Change your plan in Settings.' }, 403);
  run('UPDATE api_keys SET used=? WHERE id=?', clock.now(), r.id);
  c.set('ws', r.ws);
  await working(r.ws, next);
});
const One = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().toLowerCase().max(200).optional(),
  phone: z.string().trim().max(40).optional(),
  company: z.string().max(200).optional(),
  title: z.string().max(200).optional(),
  city: z.string().max(100).optional(),
  industry: z.string().max(100).optional(),
  website: z.string().max(300).optional(),
  opt_in: z.boolean().optional(),
  list: z.string().trim().min(1).max(80).optional(),
});
/** Finds a saved lead by email or phone, or adds a new one. */
function put(ws: string, b: z.infer<typeof One>, source: string, list: string): { id: string; isNew: boolean } {
  const old = (b.email && whose(ws, 'Email', b.email)) || (b.phone && whose(ws, 'Phone', b.phone));
  if (old) {
    if (b.opt_in) run('UPDATE leads SET opt_in=1 WHERE ws=? AND prospect=?', ws, old);
    return { id: old, isNew: false };
  }
  const pid = newContact(ws, {
    name: b.name,
    ch: 'Email',
    email: b.email,
    phone: b.phone,
    source,
    site: b.company || b.website || (source === 'form' ? 'Website form' : 'Your system'),
    data: { city: b.city || '', ind: b.industry || '', title: b.title, comp: b.company },
  });
  // The customer brought these details themselves, so there is nothing to pay for.
  for (const k of ['email', 'phone'] as const)
    if (b[k]) run('INSERT OR IGNORE INTO reveals(ws,prospect,kind) VALUES(?,?,?)', ws, pid, k);
  emit(ws, ['reveals']);
  saveLeads(ws, [pid], b.list || list, { optIn: b.opt_in });
  return { id: pid, isNew: true };
}
v1.post('/leads', async (c) => {
  const j = await c.req.json().catch(() => null),
    r = z
      .array(One)
      .min(1)
      .max(500)
      .safeParse(Array.isArray(j) ? j : [j]);
  if (!r.success)
    return c.json(
      { error: 'Each lead needs a name.', details: r.error.issues.map((i) => i.path.join('.') + ': ' + i.message) },
      400,
    );
  // Someone who asked to be taken off Leadyard is not added again.
  const out = r.data.map((b) =>
    isRemoved(b.email) || isRemoved(b.phone) ? null : put(c.get('ws'), b, 'api', 'From your system'),
  );
  return c.json({ leads: out.map((x) => (x ? { id: x.id, new: x.isNew } : { id: null, new: false, removed: true })) }, 201);
});
v1.get('/leads', (c) => {
  const ws = c.get('ws'),
    n = Math.min(500, Number(c.req.query('limit')) || 100),
    from = Math.max(0, Number(c.req.query('offset')) || 0);
  return c.json({
    leads: all('SELECT * FROM leads WHERE ws=? ORDER BY created DESC,rowid DESC LIMIT ? OFFSET ?', ws, n, from).map((l) => {
      const p = prospect(ws, l.prospect)!,
        sh = (k: string) => (get('SELECT 1 FROM reveals WHERE ws=? AND prospect=? AND kind=?', ws, l.prospect, k) ? p[k] : null);
      return {
        id: l.prospect,
        name: p.name,
        title: p.title,
        company: p.comp,
        city: p.city,
        industry: p.ind,
        email: sh('email'),
        phone: sh('phone'),
        list: l.list,
        status: l.status,
        saved: new Date(l.created).toISOString(),
      };
    }),
  });
});
const Sig = z.object({
  id: z.string().optional(),
  email: z.string().optional(),
  signal: z.enum(SIGK as [string, ...string[]]).default('Visited our site'),
});
export function signal(ws: string, pid: string, kind: string) {
  run(
    'INSERT INTO signals(ws,prospect,kind,at) VALUES(?,?,?,?) ON CONFLICT(ws,prospect) DO UPDATE SET kind=excluded.kind, at=excluded.at',
    ws,
    pid,
    kind,
    clock.now(),
  );
  emit(ws, ['catalog']);
}
v1.post('/signals', async (c) => {
  const r = Sig.safeParse(await c.req.json().catch(() => ({})));
  if (!r.success) return c.json({ error: 'Send an id or an email, and one of these signals: ' + SIGK.join(', ') }, 400);
  const ws = c.get('ws'),
    pid = r.data.id && prospect(ws, r.data.id) ? r.data.id : r.data.email && whose(ws, 'Email', r.data.email);
  if (!pid) return c.json({ error: 'No saved lead matches that.' }, 404);
  signal(ws, pid, r.data.signal);
  return c.json({ ok: true });
});
v1.post('/automations/:id/start', async (c) => {
  const r = z.object({ leads: z.array(z.string()).min(1).max(500) }).safeParse(await c.req.json().catch(() => ({}))),
    ws = c.get('ws'),
    a = auto(c.req.param('id'));
  if (!r.success) return c.json({ error: 'Send {"leads": ["id", …]}.' }, 400);
  if (!a || a.ws !== ws) return c.json({ error: 'No automation has that id.' }, 404);
  return c.json({
    started: enroll(
      a,
      r.data.leads.filter((p) => lead(ws, p)),
    ),
    on: !!a.live,
  });
});
v1.get('/automations', (c) =>
  c.json({
    automations: all('SELECT id,name,live FROM autos WHERE ws=? ORDER BY created', c.get('ws')).map((a) => ({
      id: a.id,
      name: a.name,
      on: !!a.live,
    })),
  }),
);
v1.get('/webhook', (c) => {
  const s = settings(c.get('ws'));
  return c.json({ address: s.cfg.hook.trim() || null, events: s.evs, secret: s.cfg.hookSecret });
});
// Hono copies the routes at this point, so this line has to stay below them.
pub.route('/v1', v1);

// ---- Website form ----
pub.use('/f/*', cors());
pub.get('/f/:key', (c) => {
  const w = get('SELECT settings FROM workspaces WHERE form_key=?', c.req.param('key'));
  if (!w) return c.html(page('This form is closed', ''), 404);
  const biz = JSON.parse(w.settings).biz || 'us';
  return c.html(
    page(
      'Write to ' + biz,
      `<form method="post"><input type="hidden" name="form" value="${h(c.req.query('form') || 'Contact form')}"><label>Your name<input name="name" required maxlength="200"></label><label>Email<input name="email" type="email" maxlength="200"></label><label>Phone or WhatsApp<input name="phone" maxlength="40"></label><label>How can we help?<textarea name="message" rows="4" maxlength="4000"></textarea></label><input name="website_url" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px"><label class="c"><input type="checkbox" name="consent" value="yes">You may answer me on WhatsApp or by phone</label><button>Send</button></form>`,
    ),
  );
});
pub.post('/f/:key', async (c) => {
  const w = get('SELECT id FROM workspaces WHERE form_key=?', c.req.param('key'));
  if (!w) return c.json({ error: 'This form is closed.' }, 404);
  limit('form:' + ip(c), 20, 6e5);
  const isJson = c.req.header('content-type')?.includes('json'),
    b = (isJson ? await c.req.json().catch(() => ({})) : await c.req.parseBody()) as Row,
    str = (k: string, n = 200) =>
      String(b[k] || '')
        .trim()
        .slice(0, n),
    done = () =>
      isJson ? c.json({ ok: true }) : c.html(page('Thank you', '<p>Your message has arrived. We will get back to you soon.</p>'));
  if (str('website_url')) return done();
  const email = str('email').toLowerCase(),
    phone = str('phone', 40);
  if (!str('name') || (!email && !phone))
    return isJson
      ? c.json({ error: 'Send a name, and an email or a phone number.' }, 400)
      : c.html(
          page(
            'One more thing',
            '<p>We need your name, and an email address or a phone number to answer you. Go back and add one.</p>',
          ),
          400,
        );
  const form = str('form') || 'Contact form',
    ok = ['yes', 'true', 'on', '1'].includes(String(b.consent)),
    { id: pid } = put(
      w.id,
      { name: str('name'), email: email || undefined, phone: phone || undefined, opt_in: ok },
      'form',
      form,
    ),
    msg = str('message', 4000);
  log(w.id, pid, 'Filled in “' + form + '”', '#A9D4FF');
  if (msg)
    run(
      "UPDATE leads SET note=CASE WHEN note='' THEN ? ELSE note||char(10)||? END WHERE ws=? AND prospect=?",
      msg,
      msg,
      w.id,
      pid,
    );
  emit(w.id, ['leads'], str('name') + ' filled in “' + form + '”');
  trigger(w.id, 'tForm', [pid], (n) => !n.v.msg?.trim() || n.v.msg.trim().toLowerCase() === form.toLowerCase());
  return done();
});

// ---- Links inside emails ----
const link = (l: string, kind: string) => get('SELECT * FROM links WHERE id=? AND kind=?', l, kind);
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
/** Counts once per link. Mail scanners often fetch a link within seconds of delivery, so those are ignored. */
const count = (l: Row, kind: 'open' | 'click', what: string, col: string) => {
  if (
    clock.now() - l.at < 3000 ||
    !l.prospect ||
    !lead(l.ws, l.prospect) ||
    get(
      'SELECT 1 FROM activity WHERE ws=? AND kind=? AND prospect=? AND at>=?',
      l.ws,
      kind,
      l.prospect,
      dayStart(clock.now(), tzOf(l.ws)),
    )
  )
    return false;
  track(l.ws, kind, 'Email', l.prospect, l.auto);
  log(l.ws, l.prospect, what, col);
  emit(l.ws, ['leads']);
  return true;
};
pub.get('/o/:f', (c) => {
  const l = link(c.req.param('f').replace('.gif', ''), 'open');
  if (l) count(l, 'open', 'Opened your email', '#A9D4FF');
  return c.body(GIF, 200, { 'content-type': 'image/gif', 'cache-control': 'no-store' });
});
pub.get('/c/:l', (c) => {
  const l = link(c.req.param('l'), 'click');
  if (!l) return c.html(page('This link has expired', ''), 404);
  if (count(l, 'click', 'Opened your link', '#A9D4FF')) signal(l.ws, l.prospect, 'Visited our site');
  return c.redirect(l.url);
});
pub.get('/u/:l', (c) =>
  link(c.req.param('l'), 'unsub')
    ? c.html(
        page(
          'Stop these emails?',
          '<p>We will not write to you again.</p><form method="post"><button>Stop all emails</button></form>',
        ),
      )
    : c.html(page('This link has expired', ''), 404),
);
pub.post('/u/:l', async (c) => {
  const l = link(c.req.param('l'), 'unsub');
  if (!l) return c.html(page('This link has expired', ''), 404);
  const p = l.prospect && prospect(l.ws, l.prospect);
  if (p) {
    block(l.ws, [p.email, p.phone].filter(Boolean));
    setStatus(l.ws, p.id, 'Not interested');
    await onReply(l.ws, p.id, true);
  }
  return c.html(page('Done', '<p>You will not hear from us again.</p>'));
});

// ---- Providers ----
const wsFor = (app: string, route: unknown) =>
  get("SELECT ws FROM conns WHERE app=? AND route=? AND mode='live'", app, String(route ?? ''))?.ws as string | undefined;
/** Without a secret we cannot tell a real webhook from a forged one, so production refuses it. */
const signed = (secret: string, given: string | undefined, want: () => string) =>
  secret ? !!given && same(given, want()) : !PROD;
const later = (f: Promise<unknown>) => {
  f.catch((e) => console.error('Webhook:', e));
};
pub.get('/hooks/:w{whatsapp|instagram}', (c) =>
  env.hookVerify && c.req.query('hub.verify_token') === env.hookVerify
    ? c.text(c.req.query('hub.challenge') || '')
    : c.text('Wrong token', 403),
);
pub.post('/hooks/:w{whatsapp|instagram}', async (c) => {
  const raw = await c.req.text();
  if (!signed(env.metaSecret, c.req.header('x-hub-signature-256'), () => 'sha256=' + hmac('sha256', env.metaSecret, raw)))
    return c.text('Bad signature', 401);
  const j = JSON.parse(raw || '{}');
  for (const e of j.entry || []) {
    for (const ch of e.changes || []) {
      const v = ch.value || {},
        ws = v.messages && wsFor('wa', v.metadata?.phone_number_id);
      if (ws)
        for (const m of v.messages) {
          const text =
            m.text?.body ||
            m.button?.text ||
            m.interactive?.button_reply?.title ||
            m.interactive?.list_reply?.title ||
            (m.type && m.type !== 'reaction' ? '[' + m.type + ']' : '');
          if (text)
            later(
              receive(ws, {
                ch: 'WhatsApp',
                addr: '+' + m.from,
                name: v.contacts?.find((x: Row) => x.wa_id === m.from)?.profile?.name,
                text,
                ext: m.id,
              }),
            );
        }
    }
    for (const m of e.messaging || []) {
      const ws = wsFor('ig', e.id);
      if (ws && m.message?.text && !m.message.is_echo)
        later(
          receive(ws, { ch: 'Instagram', addr: m.sender.id, name: '@' + m.sender.id, text: m.message.text, ext: m.message.mid }),
        );
    }
  }
  return c.json({ ok: true });
});
pub.post('/hooks/tiktok', async (c) => {
  const raw = await c.req.text(),
    parts = Object.fromEntries((c.req.header('tiktok-signature') || '').split(',').map((x) => x.split('=') as [string, string]));
  if (!signed(env.tiktokSecret, parts.s, () => hmac('sha256', env.tiktokSecret, parts.t + '.' + raw)))
    return c.text('Bad signature', 401);
  const j = JSON.parse(raw || '{}'),
    m = typeof j.content === 'string' ? JSON.parse(j.content) : j.content || {},
    ws = wsFor('tt', j.user_openid || j.business_id);
  if (ws && j.event === 'im_receive_msg' && m.text?.body)
    later(
      receive(ws, {
        ch: 'TikTok',
        addr: m.conversation_id,
        name: '@' + String(m.from || m.conversation_id).replace(/^@/, ''),
        text: m.text.body,
        ext: m.message_id,
      }),
    );
  return c.json({ ok: true });
});
pub.post('/hooks/vapi', async (c) => {
  if (!signed(env.vapiSecret, c.req.header('x-vapi-secret'), () => env.vapiSecret)) return c.text('Bad secret', 401);
  const m = ((await c.req.json().catch(() => ({}))) as Row).message || {},
    x = m.call?.metadata || {};
  if (
    m.type === 'end-of-call-report' &&
    x.ws &&
    prospect(x.ws, x.prospect) &&
    get("SELECT 1 FROM conns WHERE ws=? AND app='ph' AND mode='live'", x.ws)
  ) {
    const said = String(m.artifact?.transcript || m.transcript || ''),
      sum = m.analysis?.summary || m.summary || '',
      theirs = said
        .split('\n')
        .filter((l) => /^(user|customer):/i.test(l))
        .map((l) => l.replace(/^\w+:\s*/, ''))
        .join(' ');
    if (theirs)
      later(
        receive(x.ws, {
          ch: 'Phone',
          addr: m.call.customer?.number || '',
          prospect: x.prospect,
          text: theirs,
          ext: 'vapi:' + m.call.id,
        }),
      );
    log(x.ws, x.prospect, sum ? 'Call: ' + String(sum).slice(0, 160) : theirs ? 'Call answered' : 'Call not answered', '#FF9B7A');
    emit(x.ws, ['leads']);
  }
  return c.json({ ok: true });
});
pub.post('/hooks/paystack', async (c) => {
  const raw = await c.req.text();
  if (!env.paystackKey || !same(c.req.header('x-paystack-signature') || '', hmac('sha512', env.paystackKey, raw)))
    return c.text('Bad signature', 401);
  const j = JSON.parse(raw);
  if (j.event === 'charge.success') later(confirm(j.data.reference));
  return c.text('ok');
});
pub.post('/hooks/stripe', async (c) => {
  const raw = await c.req.text(),
    parts = (c.req.header('stripe-signature') || '').split(',').map((x) => x.split('=') as [string, string]),
    at = parts.find(([k]) => k === 't')?.[1] || '',
    want = hmac('sha256', env.stripeHook, at + '.' + raw);
  if (
    !env.stripeHook ||
    Math.abs(Date.now() / 1000 - Number(at)) > 300 ||
    !parts.some(([k, v]) => k === 'v1' && same(v || '', want))
  )
    return c.text('Bad signature', 401);
  const j = JSON.parse(raw),
    ref = j.data?.object?.client_reference_id || j.data?.object?.metadata?.ref;
  if (ref && /^(checkout\.session\.(completed|async_payment_succeeded)|payment_intent\.succeeded)$/.test(j.type))
    later(confirm(String(ref)));
  return c.text('ok');
});
pub.get('/pay/done', async (c) => {
  const ref = c.req.query('reference') || '',
    ok = await confirm(ref).catch(() => false),
    plan = get('SELECT plan FROM payments WHERE ref=?', ref)?.plan;
  return c.redirect(
    '/credits' +
      '?say=' +
      encodeURIComponent(
        plan
          ? ok
            ? 'Payment received. Your new plan is on.'
            : 'The payment is not confirmed yet. Your plan starts as soon as it is.'
          : ok
            ? 'Payment received. Your credits are ready.'
            : 'The payment is not confirmed yet. Credits arrive as soon as it is.',
      ),
  );
});
