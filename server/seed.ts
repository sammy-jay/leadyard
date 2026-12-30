// Creates the demo workspace shown in the design: for the sample on the landing page and for tests. It never runs in the real app.
import { all, clock, get, id, insert, run, tx } from './db.ts';
import { hashPass, seal, sha, token } from './crypto.ts';
import { samples } from './samples.ts';
import { CONV, DEALS, LOG0, SAMPLE, TASKS } from './sample.ts';
import { at, dayStart, local } from '../shared/time.ts';
import { createWorkspace, patchSettings, prospect } from './workspace.ts';
import { K, PLAYS, parse } from '../shared/blocks.ts';
import type { Graph } from '../shared/blocks.ts';
import type { Row } from '../shared/leads.ts';

export const DEMO = { email: 'adaeze@brightdesk.example', pass: 'leadyard-demo' };
const MIN = 6e4,
  HOUR = 36e5,
  DAY = 864e5,
  TZ = 'Africa/Lagos';
const rng = (s: number) => () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) / 16777216;
/** How many leads passed each block, spread over the branches the way real runs would be. */
function counts(g: Graph, prog: number, done: number, rep: number) {
  const tot = done + prog,
    m: Record<string, number> = {},
    share = rep / (tot || 1);
  const w = (nid: string, c: number) => {
    if (m[nid] !== undefined) return;
    m[nid] = c;
    const n = g.nodes.find((x) => x.id === nid)!;
    g.edges
      .filter((e) => e.a === nid)
      .forEach((e) => {
        const y = Math.round(c * Math.min(0.9, share));
        w(
          e.b,
          n.k === 'cond'
            ? e.p === 'y'
              ? y
              : c - y
            : n.k === 'ab'
              ? Math.round(c / 2)
              : n.k === 'wait' || n.k === 'gate'
                ? Math.max(0, c - Math.ceil(prog / 2))
                : n.k === 'score'
                  ? Math.round(c * 0.8)
                  : c,
        );
      });
  };
  g.nodes.filter((n) => K[n.k].g === 0).forEach((n) => w(n.id, tot));
  return m;
}
export async function seedDemo(): Promise<string> {
  samples();
  const old = get('SELECT m.ws FROM users u JOIN members m ON m.user=u.id WHERE u.email=?', DEMO.email);
  if (old) {
    run("UPDATE workspaces SET plan='growth', plan_until=? WHERE id=? AND plan='free'", clock.now() + 30 * DAY, old.ws);
    return old.ws;
  }
  const pass = await hashPass(DEMO.pass),
    now = clock.now(),
    rand = rng(7),
    when = (days: number, h: number, mi = 0) => Math.min(now - MIN, at(now, TZ, h, mi, -days));
  return tx(() => {
    const users = [
        ['Adaeze Obi', DEMO.email],
        ['Femi Bright', 'femi@brightdesk.example'],
        ['Zainab Musa', 'zainab@brightdesk.example'],
      ].map(([name, email]) => {
        const u = { id: id('u'), email, name, contact: email, pass, created: now };
        insert('users', u);
        return u;
      }),
      ws = createWorkspace(users[0], 'Brightdesk', 2000);
    patchSettings(ws, (s) => {
      s.icp = {
        ind: ['Restaurants', 'Hotels', 'Fintech', 'Health', 'Beauty'],
        city: ['Lagos', 'Abuja'],
        level: ['Founder', 'Director', 'Head'],
      };
    });
    run("UPDATE workspaces SET credits=1524, plan='growth', plan_until=? WHERE id=?", now + 18 * DAY, ws);
    insert('members', {
      id: id('m'),
      ws,
      user: users[1].id,
      email: users[1].email,
      name: users[1].name,
      role: 'Member',
      cap: '500',
      created: now + 1,
    });
    insert('members', {
      id: id('m'),
      ws,
      user: users[2].id,
      email: users[2].email,
      name: users[2].name,
      role: 'Viewer',
      cap: '200',
      created: now + 2,
    });
    patchSettings(ws, (s) => {
      Object.assign(s, {
        onboarded: true,
        mgoal: 40,
        watch: ['Paylane', 'Healthbay', 'Coinbridge'],
        samples: true,
        sigAt: now,
        checkAt: now + DAY,
        sumAt: now + 7 * DAY,
        warmFrom: now - 60 * DAY,
        mx: { 0: [1, 1, 1], 1: [1, 0, 1], 2: [1, 0, 0], 3: [1, 1, 0], 4: [1, 1, 0], 5: [0, 1, 0] },
      });
      Object.assign(s.cfg, {
        sign: 'Adaeze, Brightdesk',
        ban: 'synergy, guarantee, cheap',
        never: 'emeka@learnloop.example\ncompetitor.example',
      });
    });
    for (const a of ['gm', 'wa', 'tt', 'gs', 'ca'])
      insert('conns', { ws, app: a, mode: 'test', label: 'Test mode', config: seal({}), created: now });

    const byName = new Map(all('SELECT id,name FROM prospects WHERE ws IS NULL').map((p) => [p.name, p.id])),
      W = [now - MIN, now - 20 * MIN, now - 2 * HOUR, when(0, 9, 14), when(1, 15), when(2, 14, 10), when(3, 12), when(6, 11)];
    const autos = (
      [
        [0, true, 9, 41, 14, 171],
        [2, true, 3, 28, 19, 0],
        [1, true, 25, 50, 6, 75],
        [4, false, 0, 16, 2, 64],
      ] as [number, boolean, number, number, number, number][]
    ).map(([p, on, prog, done, rep, used], i) => {
      const g = parse(PLAYS[p].text)!,
        aid = id('a'),
        tot = prog + done;
      if (!i) g.nodes[0].v.list = 'Restaurants';
      insert('autos', {
        id: aid,
        ws,
        name: PLAYS[p].name,
        live: on ? 1 : 0,
        nodes: JSON.stringify(g.nodes),
        edges: JSON.stringify(g.edges),
        rules: '{}',
        tick_at: g.nodes[0].k === 'tTime' ? at(now, TZ, 8, 0, (8 - local(now, TZ).wd) % 7 || 7) : now,
        created: now + i,
      });
      Object.entries(counts(g, prog, done, rep)).forEach(([node, n]) => insert('hits', { auto: aid, node, n }));
      const pool = (g.nodes[0].k === 'tTik' ? SAMPLE.soc : SAMPLE.biz) as Row[],
        steps = g.nodes.slice(1),
        each = Math.floor(used / tot),
        extra = used - each * tot;
      for (let r = 0; r < tot; r++) {
        const open = r < prog,
          replied = r >= prog && r < prog + rep,
          t = now - (r + 1) * 97 * MIN;
        insert('runs', {
          id: id('r'),
          ws,
          auto: aid,
          prospect: r < pool.length ? pool[r].id : null,
          node: open ? steps[(r * 2) % steps.length].id : null,
          status: open ? 'waiting' : 'done',
          res: open ? '' : replied ? 'Replied' : r % 2 ? 'Finished' : 'Opened, no reply',
          wake: open ? now + (2 + (r % 4)) * DAY : null,
          vars: '{}',
          credits: each + (r < extra ? 1 : 0),
          replied: replied ? 1 : 0,
          started: t - DAY,
          updated: t,
        });
      }
      return { id: aid, name: PLAYS[p].name };
    });

    const STEP: [string, string, number, string[]][] = [
      ['First message sent', '#FF9B7A', 9, ['Contacted', 'Replied', 'Meeting', 'Customer', 'Not interested']],
      ['Opened it twice', '#A9D4FF', 8, ['Replied', 'Meeting', 'Customer']],
      ['Replied', '#FFC83D', 7, ['Replied', 'Meeting', 'Customer']],
      ['Meeting booked', '#7FDDB0', 6, ['Meeting', 'Customer']],
      ['Became a customer', '#1B1726', 4, ['Customer']],
    ];
    let order = 0;
    const put = (rows: Row[], list: string, sts: string[], au: string) =>
      rows.forEach((r, i) => {
        const status = sts[i % sts.length];
        insert('leads', {
          ws,
          prospect: r.id,
          list,
          status,
          auto: status === 'New' && i % 2 ? '' : au,
          created: now - 10 * DAY - order++ * 1000,
          touched: W[((i + 1) % 7) + 1],
        });
        insert('events', { ws, prospect: r.id, t: 'Saved to ' + list, c: '#C3B1FF', at: when(10, 10) });
        STEP.filter((s) => s[3].includes(status)).forEach(([t, c, d]) =>
          insert('events', { ws, prospect: r.id, t, c, at: when(d, 11) }),
        );
      });
    put(
      SAMPLE.biz.filter((r) => r.ind === 'Restaurants' && r.email),
      'Restaurants',
      ['Replied', 'New', 'Meeting', 'Contacted', 'Contacted', 'New', 'Replied'],
      autos[0].id,
    );
    put(
      SAMPLE.ppl.filter((r) => r.dept === 'Marketing' && r.email).slice(0, 8),
      'Marketing leads',
      ['Contacted', 'New', 'Replied', 'Contacted', 'Customer', 'Contacted'],
      autos[3].id,
    );
    put(
      SAMPLE.soc.filter((r) => r.ind === 'Beauty' && r.plat === 'TikTok').slice(0, 5),
      'Beauty creators',
      ['Replied', 'New', 'Meeting', 'New'],
      autos[1].id,
    );

    const F = (o: Row) => JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { in: v, out: [] }])));
    (
      [
        ['Restaurants with no website', 'biz', { ind: ['Restaurants'], site: ['No website'] }, 1],
        ['New marketing leaders', 'ppl', { dept: ['Marketing'], sig: ['Changed job'] }, 1],
        ['Salons on TikTok', 'soc', { plat: ['TikTok'], ind: ['Beauty'] }, 0],
      ] as [string, string, Row, number][]
    ).forEach(([name, type, f, alert], i) =>
      insert('searches', { id: id('s'), ws, name, type, f: F(f), alert, checked: now, created: now - i }),
    );
    CONV.forEach((c, i) => {
      const t = [now - 20 * MIN, now - 2 * HOUR, now - 3 * HOUR, when(1, 14), when(2, 13)][i],
        pid = byName.get(c.who) || null,
        p = pid && prospect(ws, pid),
        cid = id('c');
      insert('convs', {
        id: cid,
        ws,
        prospect: pid,
        who: c.who,
        ch: c.ch,
        addr: (p && (c.ch === 'Email' ? p.email : c.ch === 'WhatsApp' ? p.phone : '')) || c.who,
        want: c.want,
        sum: c.sum,
        draft: c.draft,
        unread: ['Stop', 'Not now'].includes(c.want) ? 0 : 1,
        inbound: 1,
        last_in: t,
        updated: t,
      });
      c.msgs.forEach(([side, text]: [number, string], j: number) =>
        insert('msgs', {
          id: id('g'),
          conv: cid,
          side,
          text,
          status: side ? 'test' : 'in',
          at: t - (c.msgs.length - j) * 7 * MIN,
        }),
      );
    });
    TASKS.forEach((t, i) =>
      insert('tasks', {
        id: id('t'),
        ws,
        kind: t.kind,
        who: t.who,
        prospect: byName.get(t.who) || null,
        what: t.what,
        due: t.due === 'Today' ? dayStart(now, TZ) + i : at(now, TZ, 8, i, 1),
        auto: autos.find((a) => a.name === t.auto)?.id || '',
        text: t.text,
        told: 1,
        created: now - i,
      }),
    );
    DEALS.forEach((d, i) =>
      insert('deals', {
        id: id('d'),
        ws,
        prospect: byName.get(d.name) || null,
        name: d.name,
        val: d.val,
        stage: d.stage,
        next: d.next,
        touched: now - d.days * DAY,
        created: now - i,
      }),
    );
    const LT = [when(0, 9, 14), when(0, 8), when(1, 16), when(1, 12), when(2, 14), when(2, 11), when(3, 15), when(6, 9)],
      KIND = ['email', 'research', 'phone', 'enrich', 'ai', 'wa', 'call', 'research'],
      BY = [0, 0, 1, 0, 0, 0, 0, 1];
    LOG0.forEach(([, what, place, n], i) =>
      insert('ledger', {
        ws,
        user: users[BY[i]].id,
        auto: autos.find((a) => a.name === place)?.id || null,
        kind: KIND[i],
        what,
        place,
        n,
        at: LT[i] - i,
      }),
    );
    (
      [
        ['Trade fair cards', when(1, 12), 38, 30, 60],
        ['Old customer list', when(17, 12), 212, 171, 342],
      ] as [string, number, number, number, number][]
    ).forEach(([name, t, rows, filled, credits]) => insert('imports', { id: id('i'), ws, name, rows, filled, credits, at: t }));
    (
      [
        ['Website form', '4f2a', when(0, 8, 41)],
        ['Spreadsheet sync', '90bc', when(2, 10)],
      ] as [string, string, number][]
    ).forEach(([name, end, used], i) =>
      insert('api_keys', { id: id('k'), ws, name, hash: sha(token()), mask: 'ly_live_••••••••' + end, used, created: now + i }),
    );

    // Eight weeks of results behind the Reports page.
    const S = [88, 104, 97, 121, 130, 150, 145, 164],
      R = [20, 26, 22, 31, 34, 39, 37, 45],
      M = [3, 4, 4, 6, 7, 8, 8, 9],
      H = [
        [3, 6, 9, 5, 4, 2],
        [4, 8, 11, 6, 5, 3],
        [3, 7, 10, 7, 6, 3],
        [5, 10, 16, 9, 7, 4],
        [2, 5, 7, 4, 3, 1],
      ],
      end = dayStart(now, TZ, 1),
      sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    const add = (kind: string, ch: string, t: number, credits = 0, sig = 0) =>
        insert('activity', { ws, kind, ch, credits, sig, at: t }),
      shuffle = <T>(a: T[]) => {
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(rand() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
      };
    const mix = (n: number, parts: [string, number][]) => {
      const tot = sum(parts.map((p) => p[1])),
        out = parts.flatMap(([ch, c]) => Array<string>(Math.round((n * c) / tot)).fill(ch));
      while (out.length < n) out.push('Email');
      return shuffle(out.slice(0, n));
    };
    const late = (k: number[]) => sum(k.slice(4)),
      chans = {
        sent: [
          ['Email', 412],
          ['WhatsApp', 96],
          ['TikTok', 78],
          ['Phone', 3],
        ],
        reply: [
          ['Email', 58],
          ['WhatsApp', 61],
          ['TikTok', 34],
          ['Phone', 2],
        ],
        meeting: [
          ['Email', 11],
          ['WhatsApp', 14],
          ['TikTok', 6],
          ['Phone', 1],
        ],
      } as Record<string, [string, number][]>;
    const cells: [number, number][] = shuffle([
      ...H.flatMap((row, d) => row.flatMap((n, s) => Array.from({ length: n }, () => [d + 1, 8 + s * 2] as [number, number]))),
      ...Array.from({ length: sum(R) - sum(H.map(sum)) }, (_, i) => [i % 2 ? 6 : 0, 9 + (i % 9)] as [number, number]),
    ]);
    const queue = Object.fromEntries(
      (['sent', 'reply', 'meeting'] as const).map((k) => {
        const n = { sent: S, reply: R, meeting: M }[k];
        return [k, [...mix(late(n), chans[k]), ...mix(sum(n) - late(n), chans[k])]];
      }),
    );
    let mail = 0;
    for (let w = 7; w >= 0; w--) {
      const from = end - (8 - w) * 7 * DAY,
        spot = () => Math.min(now - MIN, from + Math.floor(rand() * 7) * DAY + (9 + rand() * 8) * HOUR);
      for (let i = 0; i < S[w]; i++) {
        const ch = queue.sent.shift()!,
          mailCost = ch === 'Email' && w > 3 && mail++ < 246 ? 1 : 0;
        add('sent', ch, spot(), ch === 'WhatsApp' ? 1 : ch === 'Phone' ? 10 : mailCost, i % 3 ? 0 : 1);
      }
      for (let i = 0; i < R[w]; i++) {
        const day0 = local(from, TZ).wd,
          j = cells.findIndex(([wd, h]) => from + ((wd - day0 + 7) % 7) * DAY + (h + 1) * HOUR < now),
          [wd, h] = cells.splice(Math.max(0, j), 1)[0];
        add(
          'reply',
          queue.reply.shift()!,
          Math.min(now - MIN, from + ((wd - day0 + 7) % 7) * DAY + (h + rand()) * HOUR),
          0,
          i % 2,
        );
      }
      for (let i = 0; i < M[w]; i++) add('meeting', queue.meeting.shift()!, spot(), 0, i % 2);
    }
    return ws;
  });
}
