// What a browser is allowed to see, one named slice at a time. Hidden emails and phone numbers never leave the server.
import { all, clock, get } from './db.ts';
import { env } from './env.ts';
import { where } from './store.ts';
import { isAdmin } from './auth.ts';
import { dayName } from './billing.ts';
import { at, dayStart, local } from '../shared/time.ts';
import { connections, memberUsed, settings, startOfMonth, toRow, tzOf } from './workspace.ts';
import { hsh } from '../shared/leads.ts';
import { priceList } from './site.ts';
import { canPay, providerOf, savedCard } from './payments.ts';
import { directory, paidSearch, sources } from './sources.ts';
import { CURRENCIES, PLANS } from '../shared/plans.ts';
import type { PlanId } from '../shared/plans.ts';
import type { Row } from '../shared/leads.ts';

const J = JSON.parse;
const age = (ts: number, tz: string) => {
  const n = clock.now(),
    d = n - ts;
  return d < 36e5
    ? 0
    : d < 6 * 36e5 && ts >= dayStart(n, tz)
      ? 1
      : ts >= dayStart(n, tz)
        ? 2
        : ts >= dayStart(n, tz, -1)
          ? 3
          : ts >= dayStart(n, tz, -2)
            ? 4
            : 5;
};

export function catalog(ws: string) {
  const s = settings(ws),
    tz = tzOf(ws),
    out: Record<string, Row[]> = { ppl: [], cmp: [], biz: [], soc: [], web: [] },
    own = new Map(all('SELECT * FROM signals WHERE ws=?', ws).map((x) => [x.prospect, x]));
  const rows = all(
    'SELECT * FROM prospects WHERE ws=? OR (ws IS NULL AND (? OR id IN (SELECT prospect FROM leads WHERE ws=?))) ORDER BY rowid',
    ws,
    s.samples && env.sampleLeads ? 1 : 0,
    ws,
  );
  for (const p of rows) {
    const r = toRow(p, own.get(p.id));
    r.age = !r.sig ? 0 : r.sigAt ? age(r.sigAt, tz) : hsh(+p.id.slice(1) * 3 + p.id.charCodeAt(0), 6);
    r.email = !!p.email || !!r.hasEmail;
    r.phone = !!p.phone;
    delete r.sigAt;
    out[p.ty]?.push(r);
  }
  return out;
}

function stats(ws: string) {
  const now = clock.now(),
    tz = tzOf(ws),
    DAY = 864e5,
    act = all('SELECT kind,ch,credits,sig,at FROM activity WHERE ws=? AND at>=?', ws, now - 91 * DAY),
    chans = ['Email', 'WhatsApp', 'TikTok', 'Instagram', 'Phone'];
  const per = Object.fromEntries(
    [7, 30, 90].map((d) => {
      const A = act.filter((x) => x.at >= now - d * DAY);
      return [
        d,
        chans.map((ch) => {
          const c = A.filter((x) => x.ch === ch),
            n = (k: string) => c.filter((x) => x.kind === k).length;
          return {
            ch,
            sent: n('sent'),
            replies: n('reply'),
            meetings: n('meeting'),
            credits: c.reduce((t, x) => t + x.credits, 0),
          };
        }),
      ];
    }),
  );
  const end = dayStart(now, tz, 1),
    weeks = Array.from({ length: 8 }, (_, i) => {
      const from = end - (8 - i) * 7 * DAY,
        W = act.filter((x) => x.at >= from && x.at < from + 7 * DAY),
        n = (k: string) => W.filter((x) => x.kind === k).length;
      return { from, sent: n('sent'), replies: n('reply'), meetings: n('meeting') };
    });
  const heat = Array.from({ length: 5 }, () => [0, 0, 0, 0, 0, 0]);
  act
    .filter((x) => x.kind === 'reply' && x.at >= end - 56 * DAY)
    .forEach((x) => {
      const l = local(x.at, tz),
        slot = Math.floor((l.h - 8) / 2);
      if (l.wd > 0 && l.wd < 6 && slot >= 0 && slot < 6) heat[l.wd - 1][slot]++;
    });
  const rate = (sig: number) => {
    const s = act.filter((x) => x.sig === sig && x.kind === 'sent').length;
    return s ? act.filter((x) => x.sig === sig && x.kind === 'reply').length / s : 0;
  };
  return {
    month: get("SELECT COUNT(*) n FROM activity WHERE ws=? AND kind='meeting' AND at>=?", ws, startOfMonth(ws))!.n,
    per,
    weeks,
    heat,
    sigRate: rate(1),
    coldRate: rate(0),
  };
}

const autoNames = (ws: string) =>
  new Map<string, string>(all('SELECT id,name FROM autos WHERE ws=?', ws).map((a) => [a.id, a.name]));
const RAW =
  'Ngozi Eze, Healthbay\nTunde Ade, Paylane\nGolden Kitchen\nshipstack.example\nBola Were, Rentably\nCedar Dental\nunknown person';
type Slice = (ws: string, user: Row) => Row;
export const SLICES: Record<string, Slice> = {
  me: (ws, u) => {
    const m = get('SELECT role FROM members WHERE ws=? AND user=?', ws, u.id);
    return {
      user: { id: u.id, email: u.email, role: m?.role || 'Viewer', admin: isAdmin(u) },
      server: {
        url: env.url,
        ai: env.aiOn,
        testMode: env.testMode,
        google: !!env.googleId,
        /** Which currencies can be paid with. */
        pay: Object.fromEntries(CURRENCIES.map((c) => [c, env.testMode || !!providerOf(c)])),
        canBuy: env.testMode || canPay(),
        ...(env.here ? { db: where() } : {}),
        packs: env.packs,
        prices: priceList(),
        sampleRaw: env.sampleLeads && settings(ws).samples ? RAW : '',
        formUrl: env.url + '/f/' + get('SELECT form_key k FROM workspaces WHERE id=?', ws)!.k,
        sources: sources(),
        directory: directory(),
        /** Finding people costs credits here, with their email address included. */
        paidPeople: paidSearch('ppl'),
      },
    };
  },
  settings: (ws, u) => {
    const {
      cfg: { hookSecret: _h, ...cfg },
      biz,
      samples: _s,
      warmFrom: _w,
      lowTold: _l,
      ...s
    } = settings(ws);
    return { ...s, cfg: { ...cfg, biz, name: u.name, email: u.contact, two: !!u.two } };
  },
  conn: (ws) => ({
    conn: connections(ws),
    connInfo: Object.fromEntries(
      all('SELECT app,label,error FROM conns WHERE ws=?', ws).map((c) => [c.app, { label: c.label, error: c.error }]),
    ),
  }),
  credits: (ws, u) => {
    const w = get('SELECT credits,max_credits,plan,plan_until,plan_next FROM workspaces WHERE id=?', ws)!,
      card = savedCard(ws),
      owner = !!get("SELECT 1 FROM members WHERE ws=? AND user=? AND role='Owner'", ws, u.id);
    return {
      plan: { id: w.plan, next: w.plan_next, on: w.plan_until ? dayName(ws, w.plan_until) : '' },
      credits: w.credits,
      maxC: w.max_credits,
      hasCard: !!card,
      cardCur: card?.cur || '',
      bills: owner
        ? all("SELECT * FROM payments WHERE ws=? AND status IN ('paid','refunded') ORDER BY at DESC,rowid DESC LIMIT 24", ws).map(
            (p) => ({
              ref: p.ref,
              at: p.at,
              what: p.plan ? (PLANS[p.plan as PlanId]?.name || p.plan) + ' plan' : p.n.toLocaleString('en') + ' credits',
              amount: p.amount / 100,
              currency: p.currency || env.packCurrency,
              status: p.status,
            }),
          )
        : [],
      log: all('SELECT at,what,place,n,kind FROM ledger WHERE ws=? ORDER BY at DESC,id DESC LIMIT 10', ws),
      usedBy: all('SELECT kind,SUM(n) n FROM ledger WHERE ws=? AND at>=? GROUP BY kind ORDER BY n DESC', ws, startOfMonth(ws)),
    };
  },
  reveals: (ws) => {
    const shown: Row = {};
    all('SELECT r.prospect,r.kind,p.email,p.phone FROM reveals r JOIN prospects p ON p.id=r.prospect WHERE r.ws=?', ws).forEach(
      (x) => {
        (shown[x.prospect] ||= {})[x.kind] = x[x.kind];
      },
    );
    return {
      shown,
      notes: Object.fromEntries(all('SELECT prospect,text FROM research WHERE ws=?', ws).map((x) => [x.prospect, x.text])),
    };
  },
  finds: (ws) => ({
    finds: all('SELECT id,type,name,total,at FROM finds WHERE ws=? ORDER BY at DESC,rowid DESC LIMIT 8', ws),
  }),
  searches: (ws) => ({
    searches: all('SELECT * FROM searches WHERE ws=? ORDER BY created DESC,rowid DESC', ws).map((x) => ({
      id: x.id,
      name: x.name,
      type: x.type,
      f: J(x.f),
      word: x.word || '',
      site: x.site || '',
      alert: !!x.alert,
    })),
  }),
  leads: (ws) => {
    const names = autoNames(ws),
      ev = new Map<string, Row[]>();
    all('SELECT prospect,t,c,at FROM events WHERE ws=? ORDER BY at,id', ws).forEach((e) => {
      const l = ev.get(e.prospect) || [];
      l.push({ t: e.t, c: e.c, at: e.at });
      ev.set(e.prospect, l);
    });
    return {
      leads: all(
        'SELECT l.*,p.ty,p.name,p.data FROM leads l JOIN prospects p ON p.id=l.prospect WHERE l.ws=? ORDER BY l.created DESC,l.rowid DESC',
        ws,
      ).map((l) => ({
        id: l.prospect,
        ty: l.ty,
        name: l.name,
        list: l.list,
        status: l.status,
        auto: names.get(l.auto) || '',
        note: l.note,
        at: l.touched,
        line: (ev.get(l.prospect) || []).slice(-12),
        ...pick(J(l.data)),
      })),
    };
  },
  convs: (ws) => {
    const by = new Map<string, Row[]>();
    all('SELECT m.* FROM msgs m JOIN convs c ON c.id=m.conv WHERE c.ws=? ORDER BY m.at,m.rowid', ws).forEach((m) => {
      const l = by.get(m.conv) || [];
      l.push([m.side, m.text, m.status]);
      by.set(m.conv, l);
    });
    return {
      convs: all('SELECT * FROM convs WHERE ws=? AND inbound=1 ORDER BY updated DESC LIMIT 300', ws).map((c) => ({
        id: c.id,
        pid: c.prospect,
        who: c.who,
        ch: c.ch,
        at: c.updated,
        want: c.want,
        sum: c.sum,
        draft: c.draft,
        unread: !!c.unread,
        sent: !!c.sent,
        msgs: (by.get(c.id) || []).slice(-60),
      })),
    };
  },
  tasks: (ws) => {
    const names = autoNames(ws),
      tz = tzOf(ws),
      end = dayStart(clock.now(), tz, 1);
    return {
      tasks: all(
        'SELECT * FROM tasks WHERE ws=? AND (done IS NULL OR done>=?) ORDER BY done IS NOT NULL,due,created DESC,rowid',
        ws,
        dayStart(clock.now(), tz),
      ).map((t) => ({
        id: t.id,
        kind: t.kind,
        who: t.who,
        what: t.what,
        due: t.due < end ? 'Today' : 'Tomorrow',
        auto: names.get(t.auto) || t.auto,
        text: t.text,
        done: !!t.done,
      })),
    };
  },
  deals: (ws) => ({
    deals: all('SELECT * FROM deals WHERE ws=? ORDER BY created DESC,rowid', ws).map((d) => ({
      id: d.id,
      name: d.name,
      val: d.val,
      stage: d.stage,
      next: d.next,
      days: Math.floor((clock.now() - d.touched) / 864e5),
    })),
  }),
  autos: (ws) => {
    const S = new Map(
        all(
          "SELECT auto,SUM(status IN ('active','waiting')) prog,SUM(status NOT IN ('active','waiting')) done,SUM(replied) rep,SUM(credits) used FROM runs WHERE ws=? GROUP BY auto",
          ws,
        ).map((x) => [x.auto, x]),
      ),
      H = new Map<string, Row>();
    all('SELECT h.* FROM hits h JOIN autos a ON a.id=h.auto WHERE a.ws=?', ws).forEach((h) => {
      const m = H.get(h.auto) || {};
      m[h.node] = h.n;
      H.set(h.auto, m);
    });
    return {
      autos: all('SELECT * FROM autos WHERE ws=? ORDER BY created,rowid', ws).map((a) => {
        const s = S.get(a.id);
        return {
          id: a.id,
          name: a.name,
          on: !!a.live,
          prog: s?.prog || 0,
          done: s?.done || 0,
          rep: s?.rep || 0,
          used: s?.used || 0,
          nodes: J(a.nodes),
          edges: J(a.edges),
          rules: J(a.rules),
          hits: H.get(a.id) || {},
        };
      }),
    };
  },
  team: (ws) => ({
    team: all('SELECT * FROM members WHERE ws=? ORDER BY created,rowid', ws).map((m) => ({
      id: m.id,
      name: m.name,
      mail: m.email + (m.user ? '' : ', invited'),
      role: m.role,
      cap: m.cap,
      used: m.user ? memberUsed(ws, m.user) : 0,
    })),
  }),
  keys: (ws) => ({ keys: all('SELECT id,name,mask,used FROM api_keys WHERE ws=? ORDER BY created,rowid', ws) }),
  imports: (ws) => ({
    imports: all('SELECT name a,at b,rows c,filled d,credits e FROM imports WHERE ws=? ORDER BY at DESC LIMIT 20', ws),
  }),
  stats: (ws) => ({ stats: stats(ws) }),
};
const pick = (d: Row) => ({
  title: d.title,
  comp: d.comp,
  ind: d.ind,
  size: d.size,
  city: d.city,
  plat: d.plat,
  fol: d.fol,
  site: d.site,
});
export const slices = (ws: string, user: Row, names: string[] = Object.keys(SLICES)): Row =>
  Object.assign({}, ...names.filter((n) => SLICES[n]).map((n) => SLICES[n](ws, user)));
export { at };
