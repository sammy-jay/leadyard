// Accounts: sign up, sign in, password reset, invitations, Google and two-step sign-in.
import { Hono } from 'hono';
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import QRCode from 'qrcode';
import { z } from 'zod';
import { all, get, id, insert, run, tx } from './db.ts';
import { env, PROD, VERCEL } from './env.ts';
import { sharing } from './turns.ts';
import { checkPass, checkTotp, hashPass, seal, open, sha, token, totpSecret } from './crypto.ts';
import * as google from './google.ts';
import { systemMail, mailReady } from './mail.ts';
import { createWorkspace, emit, paused, planOf, settings } from './workspace.ts';
import { working } from './usage.ts';
import type { Row } from '../shared/leads.ts';

export type Vars = { Variables: { user: Row; ws: string; role: string; session: string } };
export const fail = (m: string, status: 400 | 401 | 403 | 404 | 409 | 429 | 502 = 400): never => {
  throw new HTTPException(status, { message: m });
};
export async function body<T extends z.ZodType>(c: Context, s: T): Promise<z.infer<T>> {
  const r = s.safeParse(await c.req.json().catch(() => ({})));
  return r.success ? r.data : fail(r.error.issues[0].message);
}

const hits = new Map<string, number[]>();
/** At most `n` calls in `ms` for a key. Kept in memory, or in the database when several servers have to agree. */
export function limit(key: string, n: number, ms: number) {
  const now = Date.now(),
    old = sharing() ? JSON.parse(get('SELECT tries FROM limits WHERE id=?', key)?.tries || '[]') : hits.get(key) || [],
    L = (old as number[]).filter((t) => t > now - ms);
  if (L.length >= n) fail('Too many tries. Wait a few minutes.', 429);
  L.push(now);
  if (sharing()) return void run('INSERT OR REPLACE INTO limits(id,tries,until) VALUES(?,?,?)', key, JSON.stringify(L), now + ms);
  hits.set(key, L);
  if (hits.size > 20000) for (const [k, v] of hits) if (v[v.length - 1] < now - 36e5) hits.delete(k);
}
export const ip = (c: Context) =>
  ((VERCEL || process.env.TRUST_PROXY === 'on') && c.req.header('x-forwarded-for')?.split(',')[0].trim()) ||
  (c.env as { from?: string } | undefined)?.from ||
  'local';

const secure = env.url.startsWith('https:'),
  COOKIE = secure ? '__Host-ly' : 'ly',
  cookie = { httpOnly: true, sameSite: 'Lax', path: '/', secure } as const;
/** An admin of the whole platform, not of one team. */
export const isAdmin = (u: Row) => !!u.verified && !u.blocked && env.admins.has(u.email);
const BLOCKED = 'This account is blocked. Write to us from the Contact page if that is a mistake.';
function startSession(c: Context, user: Row, ws?: string, pending = false) {
  if (get('SELECT blocked FROM users WHERE id=?', user.id)?.blocked) fail(BLOCKED, 403);
  const w =
      ws ||
      get('SELECT ws FROM members WHERE user=? ORDER BY created DESC', user.id)?.ws ||
      fail('This account is no longer in a team.', 403),
    t = token();
  run('UPDATE users SET seen=? WHERE id=?', Date.now(), user.id);
  insert('sessions', { hash: sha(t), user: user.id, ws: w, seen: Date.now(), created: Date.now(), pending: pending ? 1 : 0 });
  setCookie(c, COOKIE, t, { ...cookie, maxAge: 30 * 86400 });
}
const IDLE: Record<string, number> = { '1 hour': 36e5, '1 day': 864e5, '1 week': 7 * 864e5 };
export function session(c: Context): Row | null {
  const t = getCookie(c, COOKIE),
    s = t && get('SELECT * FROM sessions WHERE hash=?', sha(t));
  if (!s) return null;
  if (Date.now() - s.seen > (IDLE[settings(s.ws).cfg.idle] || IDLE['1 week'])) {
    run('DELETE FROM sessions WHERE hash=?', s.hash);
    return null;
  }
  if (Date.now() - s.seen > 3e4) {
    run('UPDATE sessions SET seen=? WHERE hash=?', Date.now(), s.hash);
    run('UPDATE users SET seen=? WHERE id=?', Date.now(), s.user);
  }
  return s;
}
/** Requires a signed-in person who still belongs to the workspace. */
export const signedIn: MiddlewareHandler<Vars> = async (c, next) => {
  const s = session(c);
  if (!s || s.pending) return c.json({ error: 'Log in first.', pending: !!s?.pending }, 401);
  const user = get('SELECT * FROM users WHERE id=?', s.user),
    m = get('SELECT role,created,rowid FROM members WHERE ws=? AND user=?', s.ws, s.user);
  if (!user || !m) return c.json({ error: 'You are no longer in this team.' }, 401);
  if (user.blocked) return c.json({ error: BLOCKED }, 401);
  if (paused(s.ws)) fail('This account is paused. Write to us from the Contact page to open it again.', 403);
  if (!user.verified) return c.json({ error: 'Confirm your email address first.', verify: user.email }, 401);
  const before = get(
      'SELECT COUNT(*) n FROM members WHERE ws=? AND (created<? OR (created=? AND rowid<?))',
      s.ws,
      m.created,
      m.created,
      m.rowid,
    )!.n,
    plan = planOf(s.ws);
  if (before >= plan.people)
    fail(
      `Your team's ${plan.name} plan is for ${plan.people === 1 ? '1 person' : plan.people + ' people'}. Ask the owner to change it.`,
      403,
    );
  c.set('user', user);
  c.set('ws', s.ws);
  c.set('role', m.role);
  c.set('session', s.hash);
  await working(s.ws, next);
};
/** Refuses changes that another website tries to make in someone's name. */
export const ownPages: MiddlewareHandler = async (c, next) => {
  if (!['GET', 'HEAD'].includes(c.req.method)) {
    const o = c.req.header('origin');
    if (o && o !== env.url && URL.parse(o)?.host !== c.req.header('host')) fail('Wrong origin.', 403);
    if (!c.req.header('content-type')?.startsWith('application/json')) fail('Send JSON.');
  }
  await next();
};
const RANK: Record<string, number> = { Viewer: 0, Member: 1, Owner: 2 };
/** Look only < Find and send < Everything. */
export const can =
  (role: string): MiddlewareHandler<Vars> =>
  async (c, next) => {
    if (RANK[c.get('role')] < RANK[role])
      fail(
        role === 'Owner'
          ? 'Only the owner can change this.'
          : 'You can look, but not change anything. Ask the owner for more access.',
        403,
      );
    await next();
  };

export const issue = (kind: string, data: Row, hours: number) => {
  const t = token();
  insert('tokens', { hash: sha(t), kind, data: JSON.stringify(data), exp: Date.now() + hours * 36e5 });
  return t;
};
export const peek = (kind: string, t: string) => {
  const r = get('SELECT * FROM tokens WHERE hash=? AND kind=? AND exp>?', sha(t), kind, Date.now());
  return r ? { ...JSON.parse(r.data), hash: r.hash } : null;
};
export const use = (kind: string, t: string) => {
  const d = peek(kind, t);
  if (d) run('DELETE FROM tokens WHERE hash=?', d.hash);
  return d;
};
export const Email = z.string().trim().toLowerCase().pipe(z.email('That email address does not look right.'));
const Pass = z.string().min(8, 'Use at least 8 characters for the password.').max(200);
export const nameOf = (email: string) =>
  email
    .split('@')[0]
    .replace(/[._+-]+/g, ' ')
    .replace(/(^| )\w/g, (x) => x.toUpperCase())
    .trim() || email;
/** A first guess at someone's name. Empty when the address does not look like a name, so setup asks. */
const guess = (email: string) =>
  /\d|^(info|hello|hi|sales|admin|contact|support|office|team|mail|enquir|inquir|marketing)/i.test(email.split('@')[0])
    ? ''
    : nameOf(email);
function addUser(email: string, name: string, pass: string | null, sub: string | null = null, verified = 1) {
  const u = { id: id('u'), email, name, contact: email, pass, google: sub, verified, created: Date.now() };
  insert('users', u);
  return u;
}
/** Turns an invitation into a membership. */
function join(user: Row, inv: Row) {
  const m = get('SELECT * FROM members WHERE id=? AND user IS NULL', inv.member);
  if (!m) fail('This invitation was withdrawn.', 404);
  if (get('SELECT 1 FROM members WHERE ws=? AND user=?', m!.ws, user.id)) fail('You are already in this team.', 409);
  run('UPDATE members SET user=?, name=? WHERE id=?', user.id, user.name, m!.id);
  emit(m!.ws, ['team']);
  return m!.ws as string;
}
export async function invite(ws: string, from: string, member: string, email: string) {
  const link = env.url + '/invite/' + issue('invite', { member, email }, 24 * 7),
    biz = settings(ws).biz;
  const sent = await systemMail(
    email,
    `${from} invited you to ${biz || 'their team'} on Leadyard`,
    `${from} added you to ${biz || 'their team'} on Leadyard. You find leads, write to them and follow up together.`,
    { link: ['Join the team', link], note: 'This works for 7 days. If you do not know them, do nothing.' },
  );
  // Without email, the person who invites passes the link on. Never for an admin's address: the link would let them be that admin.
  return (mailReady && sent) || env.admins.has(email.toLowerCase()) ? null : link;
}

/** Emails a six-digit code that proves the address. Only the newest one works. Without email set up, a server on your own computer hands it back. */
export async function sendCode(u: Row): Promise<{ verify: string; code?: string; failed?: boolean; saved?: boolean }> {
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0'),
    data = JSON.stringify({ user: u.id });
  run("DELETE FROM tokens WHERE kind='verify' AND data=?", data);
  insert('tokens', { hash: sha(u.id + ':' + code), kind: 'verify', data, exp: Date.now() + 36e5 });
  const sent = await systemMail(
    u.email,
    code + ' is your Leadyard code',
    'Type this code in Leadyard to confirm your email address.',
    { code, note: 'It works for one hour. If you did not sign up, do nothing.', now: true },
  );
  return {
    verify: u.email,
    ...(sent ? {} : { failed: true }),
    ...(mailReady ? {} : PROD && !env.here ? { saved: true } : { code }),
  };
}
export const sendReset = (u: Row) =>
  systemMail(
    u.email,
    'Choose a new Leadyard password',
    'Someone asked to reset the password for this address. If it was you, choose a new one now.',
    {
      link: ['Choose a new password', `${env.url}/reset/${issue('reset', { user: u.id }, 1)}`],
      note: 'This works for one hour. If it was not you, do nothing: your password stays the same.',
    },
  );
/** Removes sign-ups that were never confirmed, with their empty workspaces. */
export function dropUnconfirmed(before: number) {
  for (const u of all('SELECT id FROM users WHERE verified=0 AND created<?', before))
    tx(() => {
      run("DELETE FROM workspaces WHERE id IN (SELECT ws FROM members WHERE user=? AND role='Owner')", u.id);
      run('DELETE FROM sessions WHERE user=?', u.id);
      run('DELETE FROM users WHERE id=?', u.id);
    });
}
/** The person behind this request, even before they have confirmed their address. */
const newcomer = (c: Context): Row | null => {
  const s = session(c),
    u = s && !s.pending && get('SELECT * FROM users WHERE id=? AND verified=0', s.user);
  return u || null;
};

export const auth = new Hono<Vars>();
/** Who is looking at the public pages. */
auth.get('/api/auth/me', (c) => {
  const u = newcomer(c);
  if (u) return c.json({ in: false, verify: u.email });
  const s = session(c),
    m =
      s &&
      !s.pending &&
      get(
        'SELECT m.role FROM members m JOIN users u ON u.id=m.user WHERE m.ws=? AND m.user=? AND u.verified=1 AND u.blocked IS NULL',
        s.ws,
        s.user,
      );
  if (!m) return c.json({ in: false });
  const w = get('SELECT plan,plan_next FROM workspaces WHERE id=?', s!.ws)!;
  return c.json({ in: true, owner: m.role === 'Owner', plan: w.plan, next: w.plan_next });
});
auth.post('/api/auth/signup', async (c) => {
  limit('signup:' + ip(c), 10, 36e5);
  const b = await body(c, z.object({ email: Email, pass: Pass }));
  const pass = await hashPass(b.pass),
    old = get('SELECT * FROM users WHERE email=?', b.email);
  if (old?.verified) fail('There is already an account with this email. Log in instead.', 409);
  // Nobody has proved they own an unconfirmed address, so whoever signs up last may try. The same goes for a mistyped one.
  const u =
    old ||
    tx(() => {
      const mine = newcomer(c);
      if (!mine) {
        const x = addUser(b.email, guess(b.email), pass, null, 0);
        createWorkspace(x, '');
        return x;
      }
      run('UPDATE users SET email=?, contact=?, name=? WHERE id=?', b.email, b.email, guess(b.email), mine.id);
      run('UPDATE members SET email=?, name=? WHERE user=?', b.email, guess(b.email) || b.email, mine.id);
      return { ...mine, email: b.email };
    });
  run('UPDATE users SET pass=? WHERE id=?', pass, u.id);
  run('DELETE FROM sessions WHERE user=?', u.id);
  startSession(c, u);
  return c.json({ ok: true, ...(await sendCode(u)) });
});
auth.post('/api/auth/verify', async (c) => {
  const u = newcomer(c);
  if (!u) fail('Log in first.', 401);
  limit('verify:' + u!.id, 10, 9e5);
  const b = await body(c, z.object({ code: z.string().max(20) }));
  if (
    !get(
      "SELECT 1 FROM tokens WHERE kind='verify' AND hash=? AND exp>?",
      sha(u!.id + ':' + b.code.replace(/\D/g, '')),
      Date.now(),
    )
  )
    fail('That code is not right. Use the newest one we sent.');
  run("DELETE FROM tokens WHERE kind='verify' AND data=?", JSON.stringify({ user: u!.id }));
  run('UPDATE users SET verified=1 WHERE id=?', u!.id);
  return c.json({ ok: true });
});
auth.post('/api/auth/verify/again', async (c) => {
  const u = newcomer(c);
  if (!u) fail('Log in first.', 401);
  limit('again:' + u!.id, 5, 36e5);
  return c.json({ ok: true, ...(await sendCode(u!)) });
});
auth.post('/api/auth/login', async (c) => {
  const b = await body(c, z.object({ email: Email, pass: z.string().max(200) }));
  limit('login:' + ip(c), 30, 9e5);
  limit('login:' + b.email, 10, 9e5);
  const u = get('SELECT * FROM users WHERE email=?', b.email);
  if (!(await checkPass(b.pass, u?.pass || null)) || !u) fail('That email and password do not match.', 401);
  startSession(c, u!, undefined, !!u!.two);
  if (!u!.verified) {
    limit('again:' + u!.id, 5, 36e5);
    return c.json({ ok: true, ...(await sendCode(u!)) });
  }
  return c.json({ ok: true, two: !!u!.two });
});
auth.post('/api/auth/code', async (c) => {
  const s = session(c);
  if (!s?.pending) fail('Log in first.', 401);
  limit('code:' + s!.user, 6, 9e5);
  const b = await body(c, z.object({ code: z.string().max(12) })),
    u = get('SELECT * FROM users WHERE id=?', s!.user)!;
  if (!checkTotp(open(u.totp), b.code)) fail('That code is not right. Use the newest one in your app.', 401);
  run('UPDATE sessions SET pending=0 WHERE hash=?', s!.hash);
  return c.json({ ok: true });
});
auth.post('/api/auth/logout', (c) => {
  const s = session(c);
  if (s) run('DELETE FROM sessions WHERE hash=?', s.hash);
  deleteCookie(c, COOKIE, { path: '/', secure });
  return c.json({ ok: true });
});
auth.post('/api/auth/forgot', async (c) => {
  limit('forgot:' + ip(c), 6, 36e5);
  const b = await body(c, z.object({ email: Email })),
    u = get('SELECT * FROM users WHERE email=?', b.email);
  if (u) await sendReset(u);
  return c.json({ ok: true, saved: !mailReady });
});
auth.post('/api/auth/reset', async (c) => {
  const b = await body(c, z.object({ token: z.string(), pass: Pass })),
    d = use('reset', b.token);
  if (!d) fail('This link has expired. Ask for a new one.', 404);
  const u = get('SELECT * FROM users WHERE id=?', d!.user)!;
  // The link arrived at their address, which also proves the address is theirs.
  run('UPDATE users SET pass=?, verified=1 WHERE id=?', await hashPass(b.pass), u.id);
  run('DELETE FROM sessions WHERE user=?', u.id);
  startSession(c, u, undefined, !!u.two);
  return c.json({ ok: true, two: !!u.two });
});
auth.get('/api/auth/invite/:t', (c) => {
  const d = peek('invite', c.req.param('t'));
  const m = d && get('SELECT ws FROM members WHERE id=? AND user IS NULL', d.member);
  if (!m) fail('This invitation has expired. Ask for a new one.', 404);
  return c.json({ email: d!.email, biz: settings(m!.ws).biz, known: !!get('SELECT 1 FROM users WHERE email=?', d!.email) });
});
auth.post('/api/auth/invite', async (c) => {
  limit('invite:' + ip(c), 20, 9e5);
  const b = await body(c, z.object({ token: z.string(), pass: Pass })),
    d = peek('invite', b.token);
  if (!d) fail('This invitation has expired. Ask for a new one.', 404);
  let u = get('SELECT * FROM users WHERE email=?', d!.email);
  if (u && !(await checkPass(b.pass, u.pass))) fail('Use the password of your existing Leadyard account.', 401);
  const pass = u ? '' : await hashPass(b.pass);
  const ws = tx(() => {
    u ||= addUser(d!.email, nameOf(d!.email), pass);
    run('UPDATE users SET verified=1 WHERE id=?', u.id);
    const w = join(u, d!);
    run('DELETE FROM tokens WHERE hash=?', d!.hash);
    return w;
  });
  startSession(c, u!, ws, !!u!.two);
  return c.json({ ok: true, two: !!u!.two });
});

// ---- Two-step sign-in ----
auth.post('/api/2fa/start', signedIn, async (c) => {
  const u = c.get('user');
  if (u.two) fail('Two-step sign-in is already on.');
  const s = totpSecret();
  run('UPDATE users SET totp=? WHERE id=?', seal(s), u.id);
  return c.json({
    secret: s,
    qr: await QRCode.toDataURL(`otpauth://totp/Leadyard:${encodeURIComponent(u.email)}?secret=${s}&issuer=Leadyard`, {
      margin: 1,
      width: 200,
    }),
  });
});
auth.post('/api/2fa/:what{on|off}', signedIn, async (c) => {
  const u = c.get('user'),
    on = c.req.param('what') === 'on';
  limit('code:' + u.id, 6, 9e5);
  const b = await body(c, z.object({ code: z.string().max(12) }));
  if (!u.totp || !checkTotp(open(u.totp), b.code)) fail('That code is not right. Use the newest one in your app.');
  run('UPDATE users SET two=?, totp=CASE WHEN ? THEN totp ELSE NULL END WHERE id=?', on ? 1 : 0, on ? 1 : 0, u.id);
  if (on) run('DELETE FROM sessions WHERE user=? AND hash<>?', u.id, c.get('session'));
  return c.json({ ok: true });
});

// ---- Google ----
const needGoogle = () => {
  if (!env.googleId || !env.googleSecret)
    fail('Google is not set up on this server. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.');
};
const goGoogle = (c: Context, what: string, data: Row) => {
  needGoogle();
  const nonce = token(12);
  setCookie(c, 'ly_g', nonce, { ...cookie, maxAge: 600 });
  return c.redirect(google.authUrl(what, issue('google', { what, nonce, ...data }, 0.2)));
};
auth.get('/auth/google', (c) =>
  env.googleId
    ? goGoogle(c, 'login', { invite: c.req.query('invite') || '' })
    : c.redirect(
        (c.req.query('from') === 'login' ? '/login' : '/signup') +
          '?say=' +
          encodeURIComponent('Google sign-in is not set up on this server yet. Use your email.'),
      ),
);
auth.get('/auth/google/connect/:app{gm|ca|gs}', signedIn, can('Owner'), (c) =>
  goGoogle(c, c.req.param('app'), { ws: c.get('ws'), sheet: c.req.query('sheet') || '' }),
);
auth.get('/auth/google/callback', async (c) => {
  const d = use('google', c.req.query('state') || ''),
    code = c.req.query('code'),
    say = (p: string, m: string) => c.redirect(p + '?say=' + encodeURIComponent(m));
  if (!d || d.nonce !== getCookie(c, 'ly_g') || !code) return say('/login', 'Google sign-in was cancelled.');
  deleteCookie(c, 'ly_g', { path: '/', secure });
  let t: Row;
  try {
    t = await google.exchange(code);
  } catch (e) {
    console.error(e);
    return say('/login', 'Google did not accept the sign-in. Try again.');
  }
  const who = google.claims(t.id_token);
  if (d.what !== 'login') {
    const s = session(c);
    if (!s || s.pending || s.ws !== d.ws) return say('/login', 'Log in again, then connect Google.');
    if (!t.refresh_token) return say('/settings/conn', 'Google did not give lasting access. Try again.');
    const { connect } = await import('./connect.ts');
    connect(d.ws, d.what, 'live', who.email, {
      user: who.email,
      refresh: t.refresh_token,
      access: t.access_token,
      exp: Date.now() + t.expires_in * 1000,
      sheet: d.sheet,
    });
    return say('/settings/conn', 'Connected ' + who.email);
  }
  if (!who.email_verified) return say('/login', 'Google has not verified that email address.');
  const email = String(who.email).toLowerCase();
  let u = get('SELECT * FROM users WHERE google=?', who.sub) || get('SELECT * FROM users WHERE email=?', email);
  if (u?.blocked) return say('/login', BLOCKED);
  // Someone may have registered this address without owning it. Google proves ownership, so an older password stops working.
  if (u && !u.google) {
    run('UPDATE users SET google=?, pass=NULL, verified=1 WHERE id=?', who.sub, u.id);
    run('DELETE FROM sessions WHERE user=?', u.id);
  }
  const inv = d.invite && peek('invite', d.invite),
    fresh = !u;
  let ws: string | undefined;
  tx(() => {
    if (!u) u = addUser(email, who.name || nameOf(email), null, who.sub);
    if (inv && inv.email === email) {
      ws = join(u, inv);
      run('DELETE FROM tokens WHERE hash=?', inv.hash);
    } else if (fresh) createWorkspace(u, '');
  });
  startSession(c, u!, ws, !!u!.two);
  return c.redirect('/home');
});
