import { all, clock, get, id, insert, run, tx } from './db.ts';
import { env } from './env.ts';
import { dayStart, zoneOf, local } from '../shared/time.ts';
import { num, plural } from '../shared/leads.ts';
import type { Icp, Row } from '../shared/leads.ts';
import { PLANS } from '../shared/plans.ts';
import type { Plan, PlanId } from '../shared/plans.ts';
import { token } from './crypto.ts';

export interface Settings {
  biz: string;
  sell: string;
  ideal: string;
  goal: number;
  onboarded: boolean;
  icp: Icp;
  tone: string;
  example: string;
  cfg: {
    cur: string;
    tz: string;
    sign: string;
    ban: string;
    day: number;
    warm: boolean;
    track: boolean;
    unsub: string;
    never: string;
    hook: string;
    hookSecret: string;
    idle: string;
    keep: string;
  };
  alerts: Record<string, boolean>;
  gone: string[];
  watch: string[];
  mgoal: number;
  topup: boolean;
  cap: string;
  mx: Record<number, number[]>;
  evs: string[];
  samples: boolean;
  warmFrom: number;
  lowTold: boolean;
  sumAt?: number;
  checkAt?: number;
  sigAt?: number;
}
export const defaults = (biz: string, name: string): Settings => ({
  biz,
  sell: '',
  ideal: '',
  goal: 0,
  onboarded: false,
  tone: 'Friendly',
  example: '',
  icp: { ind: [], city: [], level: ['Founder', 'Director', 'Head'] },
  cfg: {
    cur: 'Naira (₦)',
    tz: 'Lagos (UTC+1)',
    sign: [name.split(' ')[0], biz].filter(Boolean).join(', '),
    ban: '',
    day: 80,
    warm: true,
    track: true,
    unsub: 'Not for you? Reply stop and we will not write again.',
    never: '',
    hook: '',
    hookSecret: 'whsec_' + token(24),
    idle: '1 week',
    keep: 'Never',
  },
  alerts: { Hiring: true, 'New branch': true, 'Visited our site': true },
  gone: [],
  watch: [],
  mgoal: 10,
  topup: false,
  cap: '500',
  mx: { 0: [1, 1, 0], 1: [1, 0, 0], 2: [1, 0, 0], 3: [1, 1, 0], 4: [1, 1, 0], 5: [0, 1, 0] },
  evs: ['New lead saved', 'Lead replied'],
  samples: true,
  warmFrom: 0,
  lowTold: false,
});
export function settings(ws: string): Settings {
  return JSON.parse(get('SELECT settings FROM workspaces WHERE id=?', ws)!.settings);
}
export function patchSettings(ws: string, fn: (s: Settings) => void): Settings {
  return tx(() => {
    const s = settings(ws);
    fn(s);
    run('UPDATE workspaces SET settings=? WHERE id=?', JSON.stringify(s), ws);
    return s;
  });
}
export const planId = (ws: string) => get('SELECT plan FROM workspaces WHERE id=?', ws)!.plan as PlanId;
export const planOf = (ws: string): Plan => PLANS[planId(ws)];
/** Switched off by an admin: nobody can use it and nothing runs or is charged. */
export const paused = (ws: string) => !!get('SELECT paused FROM workspaces WHERE id=?', ws)?.paused;
export const tzOf = (ws: string) => zoneOf(settings(ws).cfg.tz);

// ---- Live updates to open browsers ----
type Listener = (msg: { slices: string[]; toast?: string }) => void;
const listeners = new Map<string, Set<Listener>>();
export function listen(ws: string, fn: Listener) {
  const s = listeners.get(ws) || new Set();
  listeners.set(ws, s);
  s.add(fn);
  return () => {
    s.delete(fn);
    if (!s.size) listeners.delete(ws);
  };
}
export const tell = (ws: string, slices: string[], toast?: string) => listeners.get(ws)?.forEach((f) => f({ slices, toast }));
type Told = { ws: string; slices: string[]; toast?: string };
let pass: ((m: Told) => void) | null = null;
/** With several servers, the news travels along with the change it is about: see share.ts. */
export const onEmit = (f: typeof pass) => {
  pass = f;
};
export const emit = (ws: string, slices: string[], toast?: string) =>
  pass ? pass({ ws, slices, ...(toast ? { toast } : {}) }) : tell(ws, slices, toast);

/** Hooks filled in by modules that would otherwise import this one in a circle. */
export const hooks: {
  alert: (ws: string, kind: number, title: string, body: string) => void;
  event: (ws: string, name: string, data: Row) => void;
  topup: (ws: string) => void;
  listed: (ws: string, prospects: string[], list: string) => void;
} = { alert: () => {}, event: () => {}, topup: () => {}, listed: () => {} };

export const startOfMonth = (ws: string) => {
  const n = clock.now(),
    tz = tzOf(ws);
  return dayStart(n, tz, 1 - local(n, tz).d);
};
export const memberUsed = (ws: string, user: string) =>
  get('SELECT COALESCE(SUM(n),0) n FROM ledger WHERE ws=? AND user=? AND at>=?', ws, user, startOfMonth(ws))!.n as number;
export const autoSpentToday = (ws: string, auto?: string) =>
  get(
    `SELECT COALESCE(SUM(n),0) n FROM ledger WHERE ws=? AND at>=? AND ${auto ? 'auto=?' : 'auto IS NOT NULL'}`,
    ws,
    dayStart(clock.now(), tzOf(ws)),
    ...(auto ? [auto] : []),
  )!.n as number;

export class NoCredits extends Error {
  need: number;
  constructor(need: number) {
    super('You need ' + num(need) + ' more credits for that.');
    this.need = need;
  }
}
export interface Charge {
  kind: 'email' | 'phone' | 'research' | 'enrich' | 'ai' | 'wa' | 'call' | 'find';
  what: string;
  place: string;
  user?: string | null;
  auto?: string | null;
}
/** Takes credits, or throws without taking any. This is the only place a balance goes down. */
export function spend(ws: string, n: number, c: Charge) {
  if (!n) return;
  tx(() => {
    if (c.user) {
      const m = get('SELECT cap FROM members WHERE ws=? AND user=?', ws, c.user),
        cap = m && m.cap !== 'No limit' ? Number(m.cap) : Infinity,
        used = memberUsed(ws, c.user);
      if (used + n > cap)
        throw new Error('That would pass your limit of ' + num(cap) + ' credits a month. Ask the owner to raise it.');
    }
    const r = run('UPDATE workspaces SET credits=credits-? WHERE id=? AND credits>=?', n, ws, n);
    if (!r.changes) throw new NoCredits(n - get('SELECT credits FROM workspaces WHERE id=?', ws)!.credits);
    insert('ledger', {
      ws,
      user: c.user ?? null,
      auto: c.auto ?? null,
      kind: c.kind,
      what: c.what,
      place: c.place,
      n,
      at: clock.now(),
    });
  });
  const w = get('SELECT credits,max_credits FROM workspaces WHERE id=?', ws)!,
    s = settings(ws);
  if (w.credits < 100 && s.topup) hooks.topup(ws);
  if (w.credits < w.max_credits * 0.1 && !s.lowTold) {
    patchSettings(ws, (x) => {
      x.lowTold = true;
    });
    hooks.alert(ws, 4, 'Credits are running low', 'You have ' + plural(w.credits, 'credit') + ' left.');
  }
  emit(ws, ['credits', 'team']);
}
/** Charges first, then does the work, and gives the credits back if the work fails. */
export async function paid<T>(ws: string, n: number, c: Charge, work: () => Promise<T>): Promise<T> {
  if (!n) return work();
  spend(ws, n, c);
  const row = get('SELECT MAX(id) id FROM ledger WHERE ws=?', ws)!.id;
  try {
    return await work();
  } catch (e) {
    tx(() => {
      run('DELETE FROM ledger WHERE id=?', row);
      run('UPDATE workspaces SET credits=credits+? WHERE id=?', n, ws);
    });
    emit(ws, ['credits', 'team']);
    throw e;
  }
}
export function addCredits(ws: string, n: number) {
  run('UPDATE workspaces SET credits=credits+?, max_credits=MAX(max_credits,credits+?) WHERE id=?', n, n, ws);
  patchSettings(ws, (s) => {
    s.lowTold = false;
  });
  emit(ws, ['credits']);
}

// ---- Leads ----
/** One prospect with its private contact details. Never send this to a browser directly: see slices.catalog. */
export function prospect(ws: string, pid: string | null): Row | null {
  if (!pid) return null;
  const p = get('SELECT * FROM prospects WHERE id=? AND (ws=? OR ws IS NULL)', pid, ws);
  return p ? toRow(p, get('SELECT * FROM signals WHERE ws=? AND prospect=?', ws, pid)) : null;
}
export function toRow(p: Row, own?: Row): Row {
  const newer = own && (!p.sig_at || own.at > p.sig_at) ? own : null;
  return {
    ...JSON.parse(p.data),
    id: p.id,
    ty: p.ty,
    name: p.name,
    email: p.email || '',
    phone: p.phone || '',
    url: p.url || '',
    sig: newer ? newer.kind : p.sig || '',
    sigAt: newer ? newer.at : p.sig_at,
    source: p.source,
  };
}
export const lead = (ws: string, pid: string) => get('SELECT * FROM leads WHERE ws=? AND prospect=?', ws, pid);
export const log = (ws: string, pid: string, t: string, c: string) =>
  insert('events', { ws, prospect: pid, t, c, at: clock.now() });

/** Saves prospects to a list and tells automations and webhooks. Returns the ones that were new. */
export function saveLeads(ws: string, ids: string[], list: string, o: { auto?: string; optIn?: boolean } = {}): string[] {
  const now = clock.now(),
    added = tx(() =>
      ids.filter((p) => {
        if (!get('SELECT 1 FROM prospects WHERE id=? AND (ws=? OR ws IS NULL)', p, ws)) return false;
        const r = run(
          'INSERT OR IGNORE INTO leads(ws,prospect,list,status,auto,opt_in,created,touched) VALUES(?,?,?,?,?,?,?,?)',
          ws,
          p,
          list,
          'New',
          o.auto || '',
          o.optIn ? 1 : 0,
          now,
          now,
        );
        if (r.changes) log(ws, p, 'Saved to ' + list, '#C3B1FF');
        return !!r.changes;
      }),
    );
  added.forEach((p) => {
    const r = prospect(ws, p)!;
    hooks.event(ws, 'New lead saved', { id: p, name: r.name, list, type: r.ty });
  });
  if (added.length) {
    emit(ws, ['leads']);
    hooks.listed(ws, added, list);
  }
  return added;
}
const RANK: Record<string, number> = { New: 0, Contacted: 1, Replied: 2, Meeting: 3, Customer: 4, 'Not interested': 5 };
const LINE: Record<string, [string, string]> = {
  Contacted: ['First message sent', '#FF9B7A'],
  Replied: ['Replied', '#FFC83D'],
  Meeting: ['Meeting booked', '#7FDDB0'],
  Customer: ['Became a customer', '#1B1726'],
  'Not interested': ['Said no, messages stopped', '#CFC9DC'],
  New: ['Moved back to new', '#C3B1FF'],
};
/** Changes a status. With `forward`, never moves someone backwards (a follow-up must not undo "Meeting"). */
export function setStatus(ws: string, pid: string, status: string, forward = false) {
  const l = lead(ws, pid);
  if (!l || l.status === status || (forward && RANK[l.status] >= RANK[status])) return;
  run('UPDATE leads SET status=?, touched=? WHERE ws=? AND prospect=?', status, clock.now(), ws, pid);
  log(ws, pid, ...LINE[status]);
  if (status === 'Meeting') {
    const r = prospect(ws, pid)!;
    track(
      ws,
      'meeting',
      get('SELECT ch FROM convs WHERE ws=? AND prospect=? ORDER BY updated DESC', ws, pid)?.ch || 'Email',
      pid,
      l.auto || null,
      0,
      !!r.sig,
    );
    hooks.event(ws, 'Meeting booked', { id: pid, name: r.name });
  }
  emit(ws, ['leads', 'stats']);
}
export const track = (
  ws: string,
  kind: string,
  ch: string,
  pid: string | null,
  auto: string | null,
  credits = 0,
  sig = false,
) => {
  insert('activity', { ws, kind, ch, prospect: pid, auto, credits, sig: sig ? 1 : 0, at: clock.now() });
  emit(ws, ['stats']);
};

export const neverList = (s: Settings) =>
  s.cfg.never
    .split('\n')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
/** True when an address, its domain or its phone number is on the "Never contact" list. */
export function blocked(ws: string, addr: string, pid?: string | null) {
  const a = addr.trim().toLowerCase(),
    list = neverList(settings(ws)),
    digits = a.replace(/\D/g, '');
  if (pid && lead(ws, pid)?.status === 'Not interested') return true;
  return list.some(
    (x) =>
      x === a ||
      (a.includes('@') && !x.includes('@') && x.includes('.') && a.endsWith('@' + x)) ||
      (!a.includes('@') && x.replace(/\D/g, '').length > 6 && x.replace(/\D/g, '') === digits),
  );
}
export function block(ws: string, addrs: string[]) {
  patchSettings(ws, (s) => {
    const have = neverList(s);
    const add = addrs.filter((a) => a && !have.includes(a.toLowerCase()));
    if (add.length) s.cfg.never = [s.cfg.never.trim(), ...add].filter(Boolean).join('\n');
  });
  emit(ws, ['settings']);
}

export function addTask(
  ws: string,
  t: {
    kind: string;
    who: string;
    what: string;
    text: string;
    prospect?: string | null;
    auto?: string;
    run?: string;
    due?: number;
  },
) {
  const tid = id('t');
  insert('tasks', {
    id: tid,
    ws,
    kind: t.kind,
    who: t.who,
    prospect: t.prospect ?? null,
    what: t.what,
    due: t.due ?? clock.now(),
    auto: t.auto || '',
    text: t.text,
    run: t.run ?? null,
    created: clock.now(),
  });
  emit(ws, ['tasks']);
  return tid;
}
export function addDeal(ws: string, name: string, pid: string | null, stage: string, next: string, val = 0) {
  if (get("SELECT 1 FROM deals WHERE ws=? AND name=? AND stage NOT IN ('Lost','Won')", ws, name)) return false;
  insert('deals', { id: id('d'), ws, prospect: pid, name, val, stage, next, touched: clock.now(), created: clock.now() });
  emit(ws, ['deals']);
  return true;
}
export function createWorkspace(user: Row, biz: string, credits = 200): string {
  const ws = id('ws'),
    now = clock.now(),
    s = defaults(biz, user.name);
  s.samples = env.sampleLeads;
  insert('workspaces', { id: ws, settings: JSON.stringify(s), credits, max_credits: credits, form_key: token(12), created: now });
  insert('members', {
    id: id('m'),
    ws,
    user: user.id,
    email: user.email,
    name: user.name || user.email,
    role: 'Owner',
    cap: 'No limit',
    created: now,
  });
  return ws;
}
export const connections = (ws: string): Record<string, string> =>
  Object.fromEntries(all('SELECT app,mode FROM conns WHERE ws=?', ws).map((c) => [c.app, c.mode]));
