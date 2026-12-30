// The pages of the platform's owner: every customer, person, payment, credit and key. Only the addresses in ADMIN_EMAILS get in.
// Nothing here shows passwords, connected accounts' secrets, or what customers write to their own leads.
import { Hono } from 'hono';
import type { Context, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { all, clock, get, insert, run, tx } from './db.ts';
import { env, missing } from './env.ts';
import { checkPass, checkTotp, open, token } from './crypto.ts';
import { body, fail, isAdmin, limit, ownPages, sendCode, sendReset, session } from './auth.ts';
import type { Vars } from './auth.ts';
import { owner } from './alerts.ts';
import { setPlan } from './billing.ts';
import { mailProblem, mailReady, sender, systemMail } from './mail.ts';
import { PROVIDER, confirm, providerOf, savedCard } from './payments.ts';
import type { Provider } from './payments.ts';
import { csv } from './routes.ts';
import { SLICES } from './slices.ts';
import { down, where } from './store.ts';
import { approveRemoval } from './support.ts';
import { addCredits, emit, settings, tzOf } from './workspace.ts';
import { home } from './site.ts';
import { CURRENCIES, CUR_NAME, PLANS, PLAN_IDS, money } from '../shared/plans.ts';
import type { Cur, PlanId } from '../shared/plans.ts';
import { APPS, num, plural } from '../shared/leads.ts';
import type { Row } from '../shared/leads.ts';
import { dayStart, local } from '../shared/time.ts';

const DAY = 864e5,
  PAGE = 40,
  /** How long an admin can work before proving who they are again. */
  STAY = 12 * 36e5;
type C = Context<Vars>;
export const admin = new Hono<Vars>();
admin.use('/api/admin/*', ownPages);

// ---- Getting in ----
const visitor = (c: Context) => {
  const s = session(c),
    u = s && !s.pending && get('SELECT * FROM users WHERE id=?', s.user);
  return u && u.verified && !u.blocked ? { s: s as Row, u: u as Row } : null;
};
/** What this admin can prove themselves with. Someone who only uses Google first needs two-step sign-in. */
const proof = (u: Row) => (u.two ? 'code' : u.pass ? 'password' : 'none');
const waiting = () => ({
  messages: get('SELECT COUNT(*) n FROM contacts WHERE done IS NULL')!.n as number,
  removals: get("SELECT COUNT(*) n FROM tokens WHERE kind='removeok' AND exp>?", Date.now())!.n as number,
});
admin.get('/api/admin/me', (c) => {
  const v = visitor(c);
  if (!v) return c.json({ state: 'login' });
  if (!isAdmin(v.u)) return env.here && !env.admins.size ? c.json({ state: 'setup', email: v.u.email }) : fail('Not found', 404);
  const me = { name: v.u.name || v.u.email, email: v.u.email, two: !!v.u.two, tz: settings(v.s.ws).cfg.tz };
  return v.s.admin > Date.now() - STAY
    ? c.json({ state: 'in', ...me, waiting: waiting(), currency: env.packCurrency, testMode: env.testMode })
    : c.json({ state: 'confirm', how: proof(v.u), ...me });
});
admin.post('/api/admin/confirm', async (c) => {
  const v = visitor(c);
  if (!v) return fail('Log in first.', 401);
  if (!isAdmin(v.u)) return fail('Not found', 404);
  limit('admin:' + v.u.id, 8, 9e5);
  const b = await body(c, z.object({ secret: z.string().max(200) })),
    how = proof(v.u);
  if (how === 'none') fail('Turn on two-step sign-in in Settings first.');
  if (how === 'code' ? !checkTotp(open(v.u.totp), b.secret) : !(await checkPass(b.secret, v.u.pass)))
    fail(how === 'code' ? 'That code is not right. Use the newest one in your app.' : 'That password is not right.');
  run('UPDATE sessions SET admin=? WHERE hash=?', Date.now(), v.s.hash);
  insert('admin_log', { email: v.u.email, what: 'Opened the admin pages', at: clock.now() });
  return c.json({ ok: true });
});
const gate: MiddlewareHandler<Vars> = async (c, next) => {
  const v = visitor(c);
  if (!v) return c.json({ error: 'Log in first.' }, 401);
  if (!isAdmin(v.u)) return c.json({ error: 'Not found' }, 404);
  if (!(v.s.admin > Date.now() - STAY)) return c.json({ error: 'Confirm that it is you first.' }, 401);
  c.set('user', v.u);
  c.set('ws', v.s.ws);
  c.set('session', v.s.hash);
  await next();
};
admin.use('/api/admin/*', gate);

/** Writes down what an admin did. These lines cannot be changed from the app. */
const note = (
  c: C,
  what: string,
  t: { ws?: string; user?: string; target?: string; detail?: string; why?: string; n?: number } = {},
) => insert('admin_log', { email: c.get('user').email, what, ...t, at: clock.now() });

// ---- Shared pieces ----
const like = (q: string) => '%' + q.replace(/[\\%_]/g, '\\$&') + '%';
const Q = (c: Context, k: string) => (c.req.query(k) || '').trim().slice(0, 120);
const pageOf = (c: Context) => Math.max(0, Math.min(1e5, Math.floor(Number(c.req.query('page')) || 0)));
const reply = (c: Context, rows: unknown[][], name: string) =>
  c.body(csv(rows), 200, {
    'content-type': 'text/csv; charset=utf-8',
    'content-disposition': `attachment; filename="${name}.csv"`,
  });
const stamp = (t: number | null) => (t ? new Date(t).toISOString().slice(0, 16).replace('T', ' ') : '');

/** Pieces of time for charts, in the admin's own time zone, and the moment the same period before began. */
function period(c: C) {
  const days = { '7': 7, '30': 30, '90': 91, '365': 365 }[Q(c, 'days')] || 30,
    tz = tzOf(c.get('ws')),
    now = clock.now(),
    starts: number[] = [];
  if (days === 365) {
    const l = local(now, tz);
    for (let i = 11; i >= 0; i--) starts.push(dayStart(Date.UTC(l.y, l.mo - 1 - i, 1, 12), tz));
  } else for (let i = days - 1; i >= 0; i -= days === 91 ? 7 : 1) starts.push(dayStart(now, tz, -i));
  const from = starts[0];
  return {
    now,
    from,
    before: from - (now - from),
    unit: days === 365 ? 'month' : days === 91 ? 'week' : 'day',
    /** Adds rows of {at, n} up in the piece each belongs to. */
    split: (rows: Row[]) => {
      const out = starts.map((at) => ({ at, n: 0 }));
      let i = 0;
      for (const r of rows) {
        while (i < starts.length - 1 && r.at >= starts[i + 1]) i++;
        out[i].n += r.n;
      }
      return out;
    },
  };
}
const OWNER = (col: string) =>
  `(SELECT u.${col} FROM members m JOIN users u ON u.id=m.user WHERE m.ws=w.id AND m.role='Owner' ORDER BY m.created,m.rowid LIMIT 1)`;
/** On a plan that somebody paid for. The others were given theirs. */
const PAYS = `(w.plan<>'free' AND EXISTS(SELECT 1 FROM payments p WHERE p.ws=w.id AND p.plan IS NOT NULL AND p.status='paid'))`;
const SEEN = '(SELECT MAX(u.seen) FROM members m JOIN users u ON u.id=m.user WHERE m.ws=w.id)';
/** Numbers of days are worked out by SQLite, so each question stays one prepared statement. */
const daysAgo = (n: number) => `(unixepoch()*1000-${n * DAY})`,
  CUR = env.packCurrency.replace(/\W/g, '') || 'NGN';
const CUSTOMERS = `SELECT w.id,w.credits,w.plan,w.plan_until,w.plan_next,w.plan_tries,w.created,w.paused,
  json_extract(w.settings,'$.biz') biz, ${OWNER('email')} email, ${OWNER('name')} name, ${OWNER('verified')} verified,
  ${SEEN} seen, ${PAYS} pays,
  (SELECT COUNT(*) FROM members m WHERE m.ws=w.id) people,
  (SELECT COALESCE(SUM(l.n),0) FROM ledger l WHERE l.ws=w.id AND l.at>=${daysAgo(30)}) used,
  ${CURRENCIES.map((k) => `(SELECT COALESCE(SUM(p.amount),0)/100.0 FROM payments p WHERE p.ws=w.id AND p.status='paid' AND COALESCE(p.currency,'${CUR}')='${k}') paid_${k}`).join()}
  FROM workspaces w`;
/** Our currencies, the home one first. */
const mine = () => [cur(), ...CURRENCIES.filter((k) => k !== cur())];
const customer = (r: Row) => ({
  id: r.id,
  name: r.biz || r.name || r.email || 'No name yet',
  person: r.name || '',
  email: r.email || '',
  verified: !!r.verified,
  plan: r.plan,
  planName: PLANS[r.plan as PlanId]?.name || r.plan,
  until: r.plan_until,
  next: r.plan_next,
  tries: r.plan_tries,
  pays: !!r.pays,
  credits: r.credits,
  used: r.used,
  /** Different currencies are never added together. */
  paid: mine().flatMap((k) => (r['paid_' + k] ? [{ currency: k, n: r['paid_' + k] }] : [])),
  people: r.people,
  created: r.created,
  seen: r.seen,
  paused: r.paused,
});
/** What to call a workspace, also after it was deleted. */
const nameOfWs = (ws: string | null): string => {
  if (!ws) return '';
  const w = get(
    `SELECT json_extract(w.settings,'$.biz') biz, ${OWNER('name')} name, ${OWNER('email')} email FROM workspaces w WHERE w.id=?`,
    ws,
  );
  return w
    ? w.biz || w.name || w.email || 'No name yet'
    : (get("SELECT target FROM admin_log WHERE ws=? AND what='Deleted a customer'", ws)?.target || 'A customer') + ' (deleted)';
};
const named = () => {
  const seen = new Map<string, { name: string; gone: boolean }>();
  return (ws: string) => {
    if (!seen.has(ws)) seen.set(ws, { name: nameOfWs(ws), gone: !get('SELECT 1 FROM workspaces WHERE id=?', ws) });
    return seen.get(ws)!;
  };
};

// ---- Overview ----
const cur = () => env.packCurrency;
const MINE = 'COALESCE(currency,?)=?';
admin.get('/api/admin/overview', (c) => {
  const p = period(c),
    one = (sql: string, ...a: (string | number)[]) => (get(sql, ...a)!.n || 0) as number,
    twice = (sql: string, ...a: (string | number)[]) => ({
      n: one(sql, ...a, p.from, p.now + 1),
      was: one(sql, ...a, p.before, p.from),
    }),
    who = named();
  const plans = new Map(all('SELECT plan,COUNT(*) n FROM workspaces GROUP BY plan').map((x) => [x.plan, x.n]));
  return c.json({
    unit: p.unit,
    from: p.from,
    before: p.before,
    currency: cur(),
    total: one('SELECT COUNT(*) n FROM workspaces'),
    people: one('SELECT COUNT(*) n FROM users'),
    paying: one(`SELECT COUNT(*) n FROM workspaces w WHERE ${PAYS}`),
    active: one(`SELECT COUNT(*) n FROM workspaces w WHERE ${SEEN}>=?`, p.from),
    balance: one('SELECT SUM(credits) n FROM workspaces'),
    joined: twice('SELECT COUNT(*) n FROM workspaces WHERE created>=? AND created<?'),
    money: mine()
      .filter((k) => k === cur() || get(`SELECT 1 FROM payments WHERE status='paid' AND ${MINE}`, cur(), k))
      .map((k) => ({
        currency: k,
        ...twice(`SELECT SUM(amount)/100.0 n FROM payments WHERE status='paid' AND ${MINE} AND at>=? AND at<?`, cur(), k),
        chart: p.split(
          all(`SELECT at,amount/100.0 n FROM payments WHERE status='paid' AND ${MINE} AND at>=? ORDER BY at`, cur(), k, p.from),
        ),
      })),
    used: twice('SELECT SUM(n) n FROM ledger WHERE at>=? AND at<?'),
    plans: PLAN_IDS.map((id) => ({ id, name: PLANS[id].name, n: plans.get(id) || 0 })),
    charts: {
      joined: p.split(all('SELECT created at,1 n FROM workspaces WHERE created>=? ORDER BY created', p.from)),
      used: p.split(all('SELECT at,n FROM ledger WHERE at>=? ORDER BY at', p.from)),
    },
    todo: {
      ...waiting(),
      failed: one("SELECT COUNT(*) n FROM payments WHERE status='failed' AND at>=?", clock.now() - 7 * DAY),
      late: one('SELECT COUNT(*) n FROM workspaces WHERE plan_tries>0'),
      unconfirmed: one('SELECT COUNT(*) n FROM users WHERE verified=0'),
      broken: one('SELECT COUNT(DISTINCT ws) n FROM conns WHERE error IS NOT NULL'),
      mails: one('SELECT COUNT(*) n FROM mails'),
      setup: missing().length,
    },
    fresh: all(CUSTOMERS + ' ORDER BY w.created DESC,w.rowid DESC LIMIT 6').map(customer),
    payments: all("SELECT * FROM payments WHERE status='paid' ORDER BY at DESC,rowid DESC LIMIT 6").map((x) => payment(x, who)),
  });
});

// ---- Customers ----
const STATES: Record<string, string> = {
  paying: PAYS,
  gift: `(w.plan<>'free' AND NOT ${PAYS})`,
  free: "w.plan='free'",
  late: 'w.plan_tries>0',
  paused: 'w.paused IS NOT NULL',
  new: `(SELECT MIN(u.verified) FROM members m JOIN users u ON u.id=m.user WHERE m.ws=w.id AND m.role='Owner')=0`,
};
const SORTS: Record<string, string> = {
  new: 'w.created DESC,w.rowid DESC',
  seen: 'seen DESC NULLS LAST,w.created DESC',
  used: 'used DESC,w.created DESC',
  paid: `paid_${CUR} DESC,w.created DESC`,
  credits: 'w.credits DESC,w.created DESC',
};
function findCustomers(c: C) {
  const q = Q(c, 'q'),
    where = [
      STATES[Q(c, 'state')] || '1',
      q
        ? `(json_extract(w.settings,'$.biz') LIKE ?1 ESCAPE '\\' OR w.id=?2 OR EXISTS(SELECT 1 FROM members m WHERE m.ws=w.id AND (m.email LIKE ?1 ESCAPE '\\' OR m.name LIKE ?1 ESCAPE '\\')))`
        : '1',
    ].join(' AND '),
    args = q ? [like(q), q] : [];
  return { where, args, sort: SORTS[Q(c, 'sort')] || SORTS.new };
}
admin.get('/api/admin/customers', (c) => {
  const f = findCustomers(c),
    page = pageOf(c);
  return c.json({
    total: get(`SELECT COUNT(*) n FROM workspaces w WHERE ${f.where}`, ...f.args)!.n,
    size: PAGE,
    rows: all(`${CUSTOMERS} WHERE ${f.where} ORDER BY ${f.sort} LIMIT ${PAGE} OFFSET ${page * PAGE}`, ...f.args).map(customer),
  });
});
admin.get('/api/admin/customers.csv', (c) => {
  const f = findCustomers(c),
    L = all(`${CUSTOMERS} WHERE ${f.where} ORDER BY ${f.sort}`, ...f.args).map(customer);
  note(c, 'Downloaded the customer list', { detail: plural(L.length, 'customer') });
  return reply(
    c,
    [
      [
        'Customer',
        'Owner',
        'Email',
        'Email confirmed',
        'Plan',
        'Paid for',
        'Plan until',
        'Credits left',
        'Credits used in 30 days',
        ...mine().map((k) => 'Paid in ' + k),
        'People',
        'Joined',
        'Last seen',
        'Paused',
      ],
      ...L.map((x) => [
        x.name,
        x.person,
        x.email,
        x.verified ? 'Yes' : 'No',
        x.planName,
        x.plan === 'free' ? '' : x.pays ? 'Yes' : 'No',
        stamp(x.until),
        x.credits,
        x.used,
        ...mine().map((k) => x.paid.find((p) => p.currency === k)?.n || 0),
        x.people,
        stamp(x.created),
        stamp(x.seen),
        x.paused ? 'Yes' : '',
      ]),
    ],
    'customers',
  );
});
const one = (c: C) => {
  const ws = c.req.param('ws')!,
    r = get(CUSTOMERS + ' WHERE w.id=?', ws);
  return r ? customer(r) : fail('This customer does not exist any more.', 404);
};
const person = (u: Row) => ({
  id: u.id,
  name: u.name || '',
  email: u.email,
  verified: !!u.verified,
  two: !!u.two,
  google: !!u.google,
  blocked: u.blocked,
  created: u.created,
  seen: u.seen,
  admin: isAdmin(u),
  devices: get('SELECT COUNT(*) n FROM sessions WHERE user=?', u.id)!.n as number,
});
const appName = (k: string) => APPS.find((a) => a[0] === k)?.[1] || k;
admin.get('/api/admin/customers/:ws', (c) => {
  const x = one(c)!,
    ws = x.id,
    n = (t: string) => get(`SELECT COUNT(*) n FROM ${t} WHERE ws=?`, ws)!.n as number,
    w = get('SELECT memo FROM workspaces WHERE id=?', ws)!,
    who = named(),
    ai = get(
      'SELECT COALESCE(SUM(tin),0) tin,COALESCE(SUM(tout),0) tout FROM ai_use WHERE ws=? AND at>=?',
      ws,
      clock.now() - 30 * DAY,
    )!;
  return c.json({
    ...x,
    memo: w.memo,
    hasCard: !!savedCard(ws),
    mine: isMine(ws),
    leads: n('leads'),
    deals: n('deals'),
    ai,
    currency: cur(),
    team: all('SELECT * FROM members WHERE ws=? ORDER BY created,rowid', ws).map((m) => {
      const u = m.user && get('SELECT * FROM users WHERE id=?', m.user);
      return { role: m.role, email: m.email, name: m.name, joined: !!u, ...(u ? person(u) : { id: '' }) };
    }),
    autos: all(
      "SELECT a.id,a.name,a.live,(SELECT COUNT(*) FROM runs r WHERE r.auto=a.id AND r.status IN ('active','waiting')) prog FROM autos a WHERE a.ws=? ORDER BY a.live DESC,a.created",
      ws,
    ),
    conns: all('SELECT app,mode,label,error FROM conns WHERE ws=? ORDER BY created', ws).map((k) => ({
      ...k,
      app: appName(k.app),
    })),
    keys: all('SELECT id,name,mask,used,created FROM api_keys WHERE ws=? ORDER BY created,rowid', ws),
    byKind: all(
      'SELECT kind,SUM(n) n FROM ledger WHERE ws=? AND at>=? GROUP BY kind ORDER BY n DESC',
      ws,
      clock.now() - 30 * DAY,
    ),
    uses: all(
      'SELECT l.at,l.kind,l.place,l.n,u.name,u.email FROM ledger l LEFT JOIN users u ON u.id=l.user WHERE l.ws=? ORDER BY l.at DESC,l.id DESC LIMIT 8',
      ws,
    ).map(use),
    payments: all('SELECT * FROM payments WHERE ws=? ORDER BY at DESC,rowid DESC LIMIT 20', ws).map((p) => payment(p, who)),
    log: all('SELECT * FROM admin_log WHERE ws=? ORDER BY id DESC LIMIT 20', ws),
  });
});
/** An admin's own workspace. Switching that off would lock the admin out. */
const isMine = (ws: string) =>
  all('SELECT u.* FROM members m JOIN users u ON u.id=m.user WHERE m.ws=?', ws).some((u) => isAdmin(u));
const Why = z.string().trim().max(300).default('');
/** Money that was paid outside Leadyard, for example by bank transfer. */
const Paid = z.coerce.number().min(0, 'The amount cannot be below zero.').max(1e10).default(0);
const PaidIn = z.enum(CURRENCIES).default(home());
const Tell = z.boolean().default(true);
const tell = async (ws: string, on: boolean, title: string, text: string) => {
  const o = on && owner(ws);
  if (o) await systemMail(o.contact, title, text, { link: ['Open Leadyard', env.url + '/home'] });
};
const byHand = (c: C, ws: string, paid: number, currency: Cur, n: number, plan: PlanId | null) => {
  if (!paid) return;
  insert('payments', {
    ref: 'lyhand' + token(12).replace(/[^a-zA-Z0-9]/g, ''),
    ws,
    user: c.get('user').id,
    n,
    amount: Math.round(paid * 100),
    status: 'paid',
    plan,
    currency,
    at: clock.now(),
  });
};
admin.post('/api/admin/customers/:ws/credits', async (c) => {
  const x = one(c)!,
    b = await body(
      c,
      z.object({
        n: z.coerce
          .number('Type how many credits.')
          .int('Use whole credits.')
          .min(-1e7)
          .max(1e7, 'That is too many at once.')
          .refine((n) => n !== 0, 'Type how many credits.'),
        paid: Paid,
        cur: PaidIn,
        why: Why,
        tell: Tell,
      }),
    );
  if (b.n < 0 && b.paid) fail('A payment only goes with adding credits.');
  tx(() => {
    if (b.n > 0) addCredits(x.id, b.n);
    else if (!run('UPDATE workspaces SET credits=credits+? WHERE id=? AND credits>=?', b.n, x.id, -b.n).changes)
      fail(`They only have ${plural(x.credits, 'credit')}.`);
    byHand(c, x.id, b.paid, b.cur, b.n, null);
    note(c, b.n > 0 ? 'Added credits' : 'Took credits away', {
      ws: x.id,
      target: x.name,
      n: b.n,
      why: b.why,
      detail: `${num(x.credits)} before, ${num(x.credits + b.n)} after${b.paid ? '. Paid ' + money(b.paid, b.cur) + ' outside Leadyard' : ''}`,
    });
  });
  const said = plural(Math.abs(b.n), 'credit') + (b.n > 0 ? ' added' : ' taken away');
  emit(x.id, ['credits'], said + ' by Leadyard');
  await tell(x.id, b.tell, said, `You have ${plural(x.credits + b.n, 'credit')} now.`);
  return c.json({ say: said + '.' });
});
admin.post('/api/admin/customers/:ws/plan', async (c) => {
  const x = one(c)!,
    b = await body(
      c,
      z.object({
        plan: z.enum(PLAN_IDS as [PlanId, ...PlanId[]]),
        months: z.coerce
          .number('Type for how many months.')
          .int('Use whole months.')
          .min(1)
          .max(36, 'Three years at most.')
          .default(1),
        credits: z.boolean().default(true),
        renew: z.boolean().default(false),
        paid: Paid,
        cur: PaidIn,
        why: Why,
        tell: Tell,
      }),
    ),
    P = PLANS[b.plan];
  if (b.plan === 'free' && x.plan === 'free') fail('They are already on Free.');
  if (b.renew && !savedCard(x.id)) fail('There is no saved card to charge afterwards.');
  tx(() => {
    setPlan(x.id, b.plan, b);
    if (b.plan !== 'free') byHand(c, x.id, b.paid, b.cur, b.credits ? P.credits : 0, b.plan);
    note(c, 'Changed the plan', {
      ws: x.id,
      target: x.name,
      why: b.why,
      detail:
        `${x.planName} to ${P.name}` +
        (b.plan === 'free' ? '' : ` for ${plural(b.months, 'month')}${b.credits ? `, with ${num(P.credits)} credits` : ''}`) +
        (b.paid && b.plan !== 'free' ? '. Paid ' + money(b.paid, b.cur) + ' outside Leadyard' : ''),
    });
  });
  const until = get('SELECT plan_until FROM workspaces WHERE id=?', x.id)!.plan_until,
    l = until && local(until, tzOf(x.id)),
    on = l ? `${l.d} ${MONTHS[l.mo - 1]} ${l.y}` : '';
  emit(x.id, ['credits'], `You are on the ${P.name} plan now`);
  await tell(
    x.id,
    b.tell,
    `You are on the ${P.name} plan now`,
    b.plan === 'free'
      ? 'You keep your leads and the credits you have left.'
      : `It runs until ${on}.${b.credits ? ` We also added ${num(P.credits)} credits.` : ''}`,
  );
  return c.json({ say: `${x.name} is on ${P.name}${on ? ' until ' + on : ''}.` });
});
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
admin.post('/api/admin/customers/:ws/pause', async (c) => {
  const x = one(c)!,
    b = await body(c, z.object({ on: z.boolean(), why: Why, tell: Tell }));
  if (b.on && isMine(x.id)) fail('This is the workspace of an admin. Pausing it would lock them out.');
  if (b.on === !!x.paused) return c.json({ say: b.on ? 'Already paused.' : 'Already open.' });
  run('UPDATE workspaces SET paused=? WHERE id=?', b.on ? clock.now() : null, x.id);
  note(c, b.on ? 'Paused a customer' : 'Opened a customer again', { ws: x.id, target: x.name, why: b.why });
  emit(x.id, Object.keys(SLICES));
  await tell(
    x.id,
    b.tell,
    b.on ? 'Your Leadyard account is paused' : 'Your Leadyard account is open again',
    b.on
      ? 'Nobody in your team can use it for now, and nothing is sent or charged. Your leads and credits are kept. Answer this email or use our Contact page if you have questions.'
      : 'Everything is where you left it. Automations that were on carry on.',
  );
  return c.json({ say: x.name + (b.on ? ' is paused.' : ' is open again.') });
});
admin.post('/api/admin/customers/:ws/memo', async (c) => {
  const x = one(c)!,
    b = await body(c, z.object({ memo: z.string().trim().max(4000, 'Keep the note under 4,000 letters.') }));
  run('UPDATE workspaces SET memo=? WHERE id=?', b.memo, x.id);
  return c.json({ say: 'Note saved.' });
});
admin.post('/api/admin/customers/:ws/autos/off', (c) => {
  const x = one(c)!,
    n = Number(run('UPDATE autos SET live=0 WHERE ws=? AND live=1', x.id).changes);
  if (!n) return c.json({ say: 'No automation was on.' });
  note(c, 'Turned automations off', { ws: x.id, target: x.name, detail: plural(n, 'automation') });
  emit(x.id, ['autos']);
  return c.json({ say: plural(n, 'automation') + ' turned off.' });
});
/** Everything that belongs to one workspace and does not go away by itself with it. */
const OWN =
  'sessions prospects signals events reveals research searches finds runs ledger activity imports api_keys links ai_use'.split(
    ' ',
  );
const dropUser = (u: string) => {
  run('DELETE FROM sessions WHERE user=?', u);
  run("DELETE FROM tokens WHERE json_extract(data,'$.user')=?", u);
  run('DELETE FROM members WHERE user=?', u);
  run('DELETE FROM users WHERE id=?', u);
};
admin.post('/api/admin/customers/:ws/delete', async (c) => {
  const x = one(c)!,
    b = await body(c, z.object({ name: z.string().max(200), why: Why }));
  if (isMine(x.id)) fail('This is the workspace of an admin, so it cannot be deleted here.');
  if (b.name.trim().toLowerCase() !== x.name.trim().toLowerCase()) fail(`Type “${x.name}” exactly to delete it.`);
  tx(() => {
    const people = all('SELECT user FROM members WHERE ws=? AND user IS NOT NULL', x.id);
    run('DELETE FROM workspaces WHERE id=?', x.id);
    for (const t of OWN) run(`DELETE FROM ${t} WHERE ws=?`, x.id);
    // People who also work in another team keep their account.
    for (const p of people) if (!get('SELECT 1 FROM members WHERE user=?', p.user)) dropUser(p.user);
    note(c, 'Deleted a customer', {
      ws: x.id,
      target: x.name,
      why: b.why,
      detail: plural(people.length, 'person').replace('persons', 'people'),
    });
  });
  emit(x.id, Object.keys(SLICES));
  return c.json({ say: x.name + ' is deleted.' });
});

// ---- People ----
admin.get('/api/admin/people', (c) => {
  const q = Q(c, 'q'),
    state = { blocked: 'u.blocked IS NOT NULL', new: 'u.verified=0', two: 'u.two=1' }[Q(c, 'state')] || '1',
    where = `${state} AND ${q ? "(u.email LIKE ?1 ESCAPE '\\' OR u.name LIKE ?1 ESCAPE '\\')" : '1'}`,
    args = q ? [like(q)] : [];
  return c.json({
    total: get(`SELECT COUNT(*) n FROM users u WHERE ${where}`, ...args)!.n,
    size: PAGE,
    rows: all(
      `SELECT * FROM users u WHERE ${where} ORDER BY ${Q(c, 'sort') === 'seen' ? 'u.seen DESC NULLS LAST,' : ''}u.created DESC,u.rowid DESC LIMIT ${PAGE} OFFSET ${pageOf(c) * PAGE}`,
      ...args,
    ).map((u) => ({
      ...person(u),
      teams: all('SELECT ws,role FROM members WHERE user=? ORDER BY created', u.id).map((m) => ({
        ws: m.ws,
        role: m.role,
        name: nameOfWs(m.ws),
      })),
    })),
  });
});
const someone = (c: C, act = '') => {
  const u = get('SELECT * FROM users WHERE id=?', c.req.param('id')!) || fail('This person does not exist any more.', 404)!;
  if (act && env.admins.has(u.email)) fail('This is an admin, so you cannot ' + act + ' them here.');
  return u as Row;
};
admin.post('/api/admin/people/:id/:what{confirm|code|reset|out|block|unblock|two}', async (c) => {
  const what = c.req.param('what'),
    u = someone(c, { block: 'block', two: 'change', confirm: '' }[what]),
    log = (t: string) => note(c, t, { user: u.id, target: u.email }),
    out = () => Number(run('DELETE FROM sessions WHERE user=? AND hash<>?', u.id, c.get('session')).changes),
    boxed = mailReady ? '' : ' Email is not set up here, so it was only written to the data/outbox folder.';
  if (what === 'confirm') {
    if (u.verified) return c.json({ say: 'Already confirmed.' });
    run('UPDATE users SET verified=1 WHERE id=?', u.id);
    run("DELETE FROM tokens WHERE kind='verify' AND json_extract(data,'$.user')=?", u.id);
    log('Confirmed an email address');
    return c.json({ say: u.email + ' is confirmed.' });
  }
  if (what === 'code' || what === 'reset') {
    limit('adminmail:' + u.id, 5, 36e5);
    if (what === 'code' && u.verified) return c.json({ say: 'Already confirmed.' });
    const sent = what === 'code' ? !(await sendCode(u)).failed : await sendReset(u);
    if (!sent) fail('The email could not be sent. Check the email settings under System.', 502);
    log(what === 'code' ? 'Sent a new code' : 'Sent a password link');
    return c.json({
      say: (what === 'code' ? 'A new code' : 'A link to choose a new password') + ' was sent to ' + u.email + '.' + boxed,
    });
  }
  if (what === 'out') {
    const n = out();
    log('Signed someone out');
    return c.json({ say: `Signed out on ${plural(n, 'device')}.` });
  }
  if (what === 'block') {
    run('UPDATE users SET blocked=? WHERE id=?', clock.now(), u.id);
    out();
    log('Blocked someone');
    for (const m of all('SELECT ws FROM members WHERE user=?', u.id)) emit(m.ws, ['me']);
    return c.json({ say: u.email + ' cannot sign in any more.' });
  }
  if (what === 'unblock') {
    run('UPDATE users SET blocked=NULL WHERE id=?', u.id);
    log('Unblocked someone');
    return c.json({ say: u.email + ' can sign in again.' });
  }
  if (!u.two) return c.json({ say: 'Two-step sign-in is already off.' });
  run('UPDATE users SET two=0, totp=NULL WHERE id=?', u.id);
  out();
  log('Turned two-step sign-in off');
  return c.json({ say: 'Two-step sign-in is off. They can sign in with their password now.' });
});
admin.post('/api/admin/people/:id/delete', async (c) => {
  const u = someone(c, 'delete'),
    alone = all("SELECT ws FROM members WHERE user=? AND role='Owner'", u.id).find(
      (m) => !get("SELECT 1 FROM members WHERE ws=? AND role='Owner' AND user IS NOT NULL AND user<>?", m.ws, u.id),
    );
  if (alone) fail(`They are the only owner of ${nameOfWs(alone.ws)}. Delete that customer instead.`);
  const teams = all('SELECT ws FROM members WHERE user=?', u.id);
  tx(() => {
    dropUser(u.id);
    note(c, 'Deleted a person', { user: u.id, target: u.email });
  });
  for (const m of teams) emit(m.ws, ['team']);
  return c.json({ say: u.email + ' is deleted.' });
});

// ---- Payments ----
const HOW: [string, string][] = [
  ['lyauto', 'Automatic top-up'],
  ['lyplan', 'Monthly renewal'],
  ['lyhand', 'Paid outside Leadyard'],
  ['ly', 'Paid by the customer'],
];
function payment(p: Row, who: ReturnType<typeof named>) {
  const w = who(p.ws);
  return {
    ref: p.ref,
    ws: p.ws,
    name: w.name,
    gone: w.gone,
    what: p.plan ? (PLANS[p.plan as PlanId]?.name || p.plan) + ' plan' : plural(p.n, 'credit'),
    n: p.n,
    how: HOW.find(([k]) => p.ref.startsWith(k))?.[1] || '',
    hand: p.ref.startsWith('lyhand'),
    by: p.ref.startsWith('lyhand') ? '' : PROVIDER[(p.provider || 'paystack') as Provider],
    amount: p.amount / 100,
    currency: p.currency || cur(),
    // Someone who closes the payment page leaves it open for ever. After a day it will not come any more.
    status: p.status === 'pending' && p.at < clock.now() - DAY ? 'left' : p.status,
    at: p.at,
  };
}
function findPayments(c: C) {
  const q = Q(c, 'q'),
    old = daysAgo(1),
    days = [7, 30, 90, 365].find((d) => String(d) === Q(c, 'days')),
    since = days ? daysAgo(days) : 0,
    state =
      {
        paid: "p.status='paid'",
        pending: `p.status='pending' AND p.at>=${old}`,
        left: `p.status='pending' AND p.at<${old}`,
        failed: "p.status='failed'",
        refunded: "p.status='refunded'",
      }[Q(c, 'state')] || '1';
  return {
    where: `p.at>=${since} AND ${state} AND ${
      q
        ? "(p.ref LIKE ?1 ESCAPE '\\' OR EXISTS(SELECT 1 FROM workspaces w WHERE w.id=p.ws AND json_extract(w.settings,'$.biz') LIKE ?1 ESCAPE '\\') OR EXISTS(SELECT 1 FROM members m WHERE m.ws=p.ws AND (m.email LIKE ?1 ESCAPE '\\' OR m.name LIKE ?1 ESCAPE '\\')))"
        : '1'
    }`,
    args: q ? [like(q)] : [],
  };
}
admin.get('/api/admin/payments', (c) => {
  const f = findPayments(c),
    who = named();
  return c.json({
    total: get(`SELECT COUNT(*) n FROM payments p WHERE ${f.where}`, ...f.args)!.n,
    size: PAGE,
    // Different currencies are never added together.
    sums: all(
      `SELECT COALESCE(p.currency,'${CUR}') currency,SUM(p.amount)/100.0 n,COUNT(*) many FROM payments p WHERE ${f.where} AND p.status='paid' GROUP BY 1 ORDER BY n DESC`,
      ...f.args,
    ),
    open: mine().map((k) => ({ name: CUR_NAME[k], by: PROVIDER[providerOf(k)!] || '' })),
    currency: cur(),
    rows: all(
      `SELECT p.* FROM payments p WHERE ${f.where} ORDER BY p.at DESC,p.rowid DESC LIMIT ${PAGE} OFFSET ${pageOf(c) * PAGE}`,
      ...f.args,
    ).map((p) => payment(p, who)),
  });
});
admin.get('/api/admin/payments.csv', (c) => {
  const f = findPayments(c),
    who = named(),
    L = all(`SELECT p.* FROM payments p WHERE ${f.where} ORDER BY p.at DESC,p.rowid DESC`, ...f.args).map((p) => payment(p, who));
  note(c, 'Downloaded the payments', { detail: plural(L.length, 'payment') });
  return reply(
    c,
    [
      ['Date (UTC)', 'Customer', 'Bought', 'Credits', 'Amount', 'Currency', 'Status', 'How', 'Through', 'Reference'],
      ...L.map((x) => [
        stamp(x.at),
        x.name,
        x.what,
        x.n,
        x.amount,
        x.currency,
        x.status === 'left' ? 'not finished' : x.status,
        x.how,
        x.by,
        x.ref,
      ]),
    ],
    'payments',
  );
});
const bill = (c: C) =>
  (get('SELECT * FROM payments WHERE ref=?', c.req.param('ref')!) || fail('This payment does not exist.', 404)) as Row;
admin.post('/api/admin/payments/:ref/check', async (c) => {
  const p = bill(c);
  if (p.status === 'paid') return c.json({ say: 'This one is paid.' });
  const by = (p.provider || 'paystack') as Provider,
    name = PROVIDER[by];
  if (!(by === 'stripe' ? env.stripeKey : env.paystackKey) || p.ref.startsWith('lyhand') || p.status === 'refunded')
    fail(`There is nothing to ask ${name} about here.`);
  limit('check:' + p.ref, 10, 6e5);
  const ok = await confirm(p.ref).catch((e) => fail(name + ' did not answer: ' + (e as Error).message, 502));
  if (ok) note(c, 'Found a missed payment', { ws: p.ws, target: nameOfWs(p.ws), detail: p.ref });
  return c.json({ say: ok ? 'It is paid. They have what they bought now.' : name + ' has not received this money.' });
});
admin.post('/api/admin/payments/:ref/refunded', async (c) => {
  const p = bill(c),
    b = await body(c, z.object({ take: z.boolean().default(false), why: Why }));
  if (p.status !== 'paid') fail('Only a paid payment can be refunded.');
  const has = get('SELECT credits FROM workspaces WHERE id=?', p.ws)?.credits ?? 0,
    back = b.take ? Math.min(has, p.n) : 0;
  tx(() => {
    run("UPDATE payments SET status='refunded' WHERE ref=?", p.ref);
    if (back) run('UPDATE workspaces SET credits=credits-? WHERE id=?', back, p.ws);
    note(c, 'Marked a payment as refunded', {
      ws: p.ws,
      target: nameOfWs(p.ws),
      n: -back,
      why: b.why,
      detail: money(p.amount / 100, p.currency || cur()) + (back ? `, ${plural(back, 'credit')} taken back` : ''),
    });
  });
  if (back) emit(p.ws, ['credits']);
  return c.json({ say: 'Marked as refunded.' + (back ? ` ${plural(back, 'credit')} taken back.` : '') });
});

// ---- Credits and AI tokens ----
const use = (l: Row) => ({
  at: l.at,
  kind: l.kind,
  place: l.place,
  n: l.n,
  who: l.name || l.email || (l.place ? '' : 'Automatic'),
});
admin.get('/api/admin/credits', (c) => {
  const p = period(c),
    who = named(),
    sum = (sql: string, ...a: (string | number)[]) => (get(sql, ...a)!.n || 0) as number,
    ai = get(
      'SELECT COALESCE(SUM(calls),0) calls,COALESCE(SUM(tin),0) tin,COALESCE(SUM(tout),0) tout FROM ai_use WHERE at>=?',
      p.from,
    )!;
  const tokens = new Map(
    all('SELECT ws,SUM(tin) tin,SUM(tout) tout FROM ai_use WHERE at>=? GROUP BY ws', p.from).map((x) => [x.ws, x]),
  );
  return c.json({
    unit: p.unit,
    used: {
      n: sum('SELECT SUM(n) n FROM ledger WHERE at>=?', p.from),
      was: sum('SELECT SUM(n) n FROM ledger WHERE at>=? AND at<?', p.before, p.from),
    },
    sold: sum("SELECT SUM(n) n FROM payments WHERE status='paid' AND at>=?", p.from),
    given: sum("SELECT SUM(n) n FROM admin_log WHERE what='Added credits' AND at>=?", p.from),
    balance: sum('SELECT SUM(credits) n FROM workspaces'),
    ai: { ...ai, on: env.aiOn, model: env.aiModel },
    chart: p.split(all('SELECT at,n FROM ledger WHERE at>=? ORDER BY at', p.from)),
    byKind: all('SELECT kind,SUM(n) n FROM ledger WHERE at>=? GROUP BY kind ORDER BY n DESC', p.from),
    top: all(
      `SELECT w.id,w.credits,w.plan,COALESCE((SELECT SUM(n) FROM ledger l WHERE l.ws=w.id AND l.at>=?1),0) n,
        COALESCE((SELECT SUM(tin+tout) FROM ai_use a WHERE a.ws=w.id AND a.at>=?1),0) t FROM workspaces w WHERE n>0 OR t>0 ORDER BY n DESC,t DESC LIMIT 25`,
      p.from,
    ).map((x) => ({
      id: x.id,
      name: who(x.id).name,
      planName: PLANS[x.plan as PlanId]?.name,
      n: x.n,
      credits: x.credits,
      tin: tokens.get(x.id)?.tin || 0,
      tout: tokens.get(x.id)?.tout || 0,
    })),
    low: all(
      'SELECT id,credits,plan FROM workspaces WHERE credits<50 AND paused IS NULL ORDER BY credits,created DESC LIMIT 12',
    ).map((x) => ({
      id: x.id,
      name: who(x.id).name,
      planName: PLANS[x.plan as PlanId]?.name,
      credits: x.credits,
    })),
    uses: all(
      'SELECT l.ws,l.at,l.kind,l.place,l.n,u.name,u.email FROM ledger l LEFT JOIN users u ON u.id=l.user ORDER BY l.at DESC,l.id DESC LIMIT 12',
    ).map((l) => ({ ...use(l), ws: l.ws, name: who(l.ws).name })),
  });
});

// ---- Keys to the API ----
admin.get('/api/admin/keys', (c) => {
  const q = Q(c, 'q').toLowerCase(),
    who = named();
  return c.json({
    rows: all('SELECT id,ws,name,mask,used,created FROM api_keys ORDER BY COALESCE(used,0) DESC,created DESC')
      .map((k) => ({
        ...k,
        customer: who(k.ws).name,
        works: !!get("SELECT 1 FROM workspaces WHERE id=? AND paused IS NULL AND plan='agency'", k.ws),
      }))
      .filter((k) => !q || (k.customer + ' ' + k.name + ' ' + k.mask).toLowerCase().includes(q))
      .slice(0, 500),
  });
});
admin.delete('/api/admin/keys/:id', (c) => {
  const k = get('SELECT * FROM api_keys WHERE id=?', c.req.param('id')) || fail('This key is already gone.', 404)!;
  run('DELETE FROM api_keys WHERE id=?', k.id);
  note(c, 'Turned an API key off', { ws: k.ws, target: nameOfWs(k.ws), detail: `${k.name}, ending in ${k.mask.slice(-4)}` });
  emit(k.ws, ['keys']);
  return c.json({ say: k.name + ' does not work any more.' });
});

// ---- Messages and removal requests ----
admin.get('/api/admin/messages', (c) =>
  c.json({
    rows: all(
      `SELECT * FROM contacts WHERE done IS ${Q(c, 'state') === 'done' ? 'NOT NULL ORDER BY done' : 'NULL ORDER BY at'} DESC LIMIT 200`,
    ).map((m) => ({
      ...m,
      ws: get("SELECT m.ws FROM members m JOIN users u ON u.id=m.user WHERE u.email=? ORDER BY m.role='Owner' DESC", m.email)?.ws,
    })),
    removals: all("SELECT hash,data,exp FROM tokens WHERE kind='removeok' AND exp>? ORDER BY exp", Date.now()).map((t) => ({
      id: t.hash,
      ...JSON.parse(t.data),
      at: t.exp - 30 * DAY,
      until: t.exp,
    })),
  }),
);
admin.post('/api/admin/messages/:id', async (c) => {
  const b = await body(c, z.object({ done: z.boolean() }));
  if (!run('UPDATE contacts SET done=? WHERE id=?', b.done ? clock.now() : null, c.req.param('id')).changes)
    fail('This message does not exist any more.', 404);
  return c.json({ say: b.done ? 'Marked as answered.' : 'Back on the list.' });
});
admin.post('/api/admin/removals/:id/:what{yes|no}', async (c) => {
  const t =
      get("SELECT * FROM tokens WHERE hash=? AND kind='removeok'", c.req.param('id')) ||
      fail('This request is already handled.', 404)!,
    d = JSON.parse(t.data) as Row,
    yes = c.req.param('what') === 'yes';
  run('DELETE FROM tokens WHERE hash=?', t.hash);
  const n = yes ? await approveRemoval(d) : 0;
  // The address itself is not written down: they asked us to forget it.
  note(c, yes ? 'Approved a removal request' : 'Turned a removal request down', {
    detail: yes ? plural(n, 'record') + ' deleted' : '',
  });
  return c.json({
    say: yes ? `${plural(n, 'record')} deleted, and ${d.name} was told by email.` : 'The request is closed. Nothing was deleted.',
  });
});

// ---- System ----
admin.get('/api/admin/system', (c) =>
  c.json({
    db: where(),
    down: down(),
    missing: missing(),
    url: env.url,
    here: env.here,
    testMode: env.testMode,
    up: Date.now() - process.uptime() * 1000,
    memory: Math.round(process.memoryUsage().rss / 1048576),
    node: process.version,
    mail: { ready: mailReady, from: sender() },
    services: [
      {
        name: 'Finding leads',
        rows: [
          ['Local businesses', env.overture, 'OVERTURE_MAPS', 'Overture Maps, free and without a key'],
          [
            'Local businesses, second source',
            env.osm,
            'OPENSTREETMAP',
            'OpenStreetMap, free. Used when the first does not answer',
          ],
          ['People and companies', !!env.hunterKey, 'HUNTER_API_KEY', 'Hunter: names, job titles and work emails'],
          ['Social profiles', !!env.apifyToken, 'APIFY_TOKEN', 'Apify: TikTok and Instagram accounts'],
          ...(env.apolloKey ? [['People and companies', true, 'APOLLO_API_KEY', 'Apollo']] : []),
          ...(env.placesKey ? [['Local businesses', true, 'GOOGLE_PLACES_KEY', 'Google Places']] : []),
        ],
      },
      {
        name: 'Payments',
        rows: [
          ['Payments in naira', !!env.paystackKey, 'PAYSTACK_SECRET_KEY', 'Paystack'],
          [
            'Payments in US dollars',
            !!providerOf('USD'),
            'STRIPE_SECRET_KEY',
            providerOf('USD') === 'paystack' ? 'Paystack' : 'Stripe. Or PAYSTACK_USD=on once Paystack allows dollars for you',
          ],
          ...(env.stripeKey ? [['Stripe messages', !!env.stripeHook, 'STRIPE_WEBHOOK_SECRET', env.url + '/hooks/stripe']] : []),
        ],
      },
      {
        name: 'Writing and sending',
        rows: [
          ['AI writing and research', env.aiOn, 'ANTHROPIC_API_KEY', 'Claude'],
          ['Google sign-in, Gmail, Calendar and Sheets', !!(env.googleId && env.googleSecret), 'GOOGLE_CLIENT_ID', 'Google'],
          ['WhatsApp and Instagram', !!env.metaSecret, 'META_APP_SECRET', 'Meta'],
          ['TikTok messages', !!env.tiktokSecret, 'TIKTOK_APP_SECRET', 'TikTok'],
          ['AI phone calls', !!env.vapiSecret, 'VAPI_WEBHOOK_SECRET', 'Vapi'],
        ],
      },
    ].map((g) => ({ name: g.name, rows: g.rows.map(([name, on, key, by]) => ({ name, on, key, by })) })),
    prices: [
      ...PLAN_IDS.filter((p) => p !== 'free').map((p) => ({ name: PLANS[p].name + ', each month', item: p as string | number })),
      ...env.packs.map((p) => ({ name: plural(p, 'credit') + ', once', item: p })),
    ].map((x) => ({ name: x.name, in: mine().map((k) => env.price(k, x.item)) })),
    currencies: mine().map((k) => ({ id: k, name: CUR_NAME[k], by: PROVIDER[providerOf(k)!] || '' })),
    mails: all('SELECT id,mail,tries,next_at,created FROM mails ORDER BY created DESC LIMIT 50').map((m) => ({
      id: m.id,
      to: String(JSON.parse(m.mail).to || ''),
      tries: m.tries,
      next: m.next_at,
      at: m.created,
    })),
    broken: all('SELECT ws,app,error FROM conns WHERE error IS NOT NULL ORDER BY created DESC LIMIT 50').map((k) => ({
      ws: k.ws,
      name: nameOfWs(k.ws),
      app: appName(k.app),
      error: k.error,
    })),
    admins: [...env.admins].map((email) => {
      const u = get('SELECT verified,two FROM users WHERE email=?', email);
      return { email, has: !!u?.verified, two: !!u?.two };
    }),
  }),
);
admin.post('/api/admin/system/mail', async (c) => {
  limit('mailcheck', 10, 6e5);
  const bad = await mailProblem();
  return c.json({ ok: !bad, say: bad || 'Email works. Leadyard sends as ' + sender() + '.' });
});
admin.get('/api/admin/log', (c) =>
  c.json({
    total: get('SELECT COUNT(*) n FROM admin_log')!.n,
    size: PAGE,
    rows: all(`SELECT * FROM admin_log ORDER BY id DESC LIMIT ${PAGE} OFFSET ${pageOf(c) * PAGE}`).map((l) => ({
      ...l,
      ws: l.ws && get('SELECT 1 FROM workspaces WHERE id=?', l.ws) ? l.ws : null,
    })),
  }),
);
