// Runs automations. A run is one lead moving through one automation; it sleeps in the database between steps.
import { all, clock, get, id, insert, run, tx } from './db.ts';
import { safeFetch } from './http.ts';
import { claim, together, unclaim } from './turns.ts';
import { isInterested, readFor, research as aiResearch, writeFor } from './ai.ts';
import { CannotSend, WINDOW, call, ownerName, render, send } from './channels.ts';
import { addRow, freeSlots, offerText } from './google.ts';
import { findLive, lookup, pageText, readSite, siteFacts } from './sources.ts';
import {
  NoCredits,
  addDeal,
  addTask,
  autoSpentToday,
  connections,
  emit,
  hooks,
  lead,
  log,
  planOf,
  prospect,
  saveLeads,
  setStatus,
  settings,
  spend,
  tzOf,
  paused,
} from './workspace.ts';
import { working } from './usage.ts';
import { at, cityZone, dayStart, nextSchedule, waitMs, windowAt } from '../shared/time.ts';
import { K, issuesOf, portsOf } from '../shared/blocks.ts';
import type { Graph, Node } from '../shared/blocks.ts';
import { APPS, fits, readSearch, scoreOf, subOf } from '../shared/leads.ts';
import type { Row } from '../shared/leads.ts';

export const RULES = { from: '08:00', to: '17:00', cap: '50', stop: true, budget: '200', wk: true };
type Auto = { id: string; ws: string; name: string; live: number; graph: Graph; rules: typeof RULES };
export function auto(aid: string): Auto | null {
  const a = get('SELECT * FROM autos WHERE id=?', aid);
  return a
    ? {
        id: a.id,
        ws: a.ws,
        name: a.name,
        live: a.live,
        graph: { nodes: JSON.parse(a.nodes), edges: JSON.parse(a.edges) },
        rules: { ...RULES, ...JSON.parse(a.rules) },
      }
    : null;
}
const nextOf = (g: Graph, node: string, port: string | number = 0) =>
  g.edges.find((e) => e.a === node && e.p === port)?.b || null;
const hit = (a: string, node: string) =>
  run('INSERT INTO hits(auto,node,n) VALUES(?,?,1) ON CONFLICT(auto,node) DO UPDATE SET n=n+1', a, node);
export const problems = (a: Auto) =>
  issuesOf(a.graph, connections(a.ws), (x) => APPS.find((q) => q[0] === x)![1], planOf(a.ws).calls);

/** Puts leads into an automation. Leads already in it are left alone. Returns how many joined. */
export function enroll(a: Auto, pids: (string | null)[], o: { vars?: Row; again?: boolean; from?: string } = {}): number {
  const start = a.graph.nodes.find((n) => K[n.k].g === 0),
    node = o.from ?? (start && nextOf(a.graph, start.id));
  if (!node) return 0;
  const added = tx(() =>
    pids.filter((p) => {
      if (
        p &&
        (get(`SELECT 1 FROM runs WHERE auto=? AND prospect=? ${o.again ? "AND status IN ('active','waiting')" : ''}`, a.id, p) ||
          lead(a.ws, p)?.status === 'Not interested')
      )
        return false;
      insert('runs', {
        id: id('r'),
        ws: a.ws,
        auto: a.id,
        prospect: p,
        node,
        status: 'waiting',
        wake: clock.now(),
        vars: JSON.stringify(o.vars || {}),
        updated: clock.now(),
      });
      if (start) hit(a.id, start.id);
      if (p) run('UPDATE leads SET auto=?, touched=? WHERE ws=? AND prospect=?', a.id, clock.now(), a.ws, p);
      return true;
    }),
  ).length;
  if (added) emit(a.ws, ['autos', 'leads']);
  return added;
}
/** Starts every live automation whose first block matches what just happened. */
export function trigger(ws: string, kind: string, pids: string[], match: (n: Node) => boolean, vars?: Row) {
  for (const x of all('SELECT id FROM autos WHERE ws=? AND live=1', ws)) {
    const a = auto(x.id)!,
      n = a.graph.nodes.find((q) => q.k === kind);
    if (n && match(n)) enroll(a, pids, { vars, again: kind === 'tReply' || kind === 'tTik' || kind === 'tIg' });
  }
}
hooks.listed = (ws, pids, list) => trigger(ws, 'tList', pids, (n) => !n.v.list || n.v.list === 'Any list' || n.v.list === list);

const save = (r: Row) =>
  run(
    'UPDATE runs SET node=?,status=?,res=?,wake=?,vars=?,credits=?,started=?,updated=? WHERE id=?',
    r.node,
    r.status,
    r.res,
    r.wake,
    JSON.stringify(r.vars),
    r.credits,
    r.started,
    clock.now(),
    r.id,
  );
const finish = (r: Row, res: string, status = 'done') => {
  r.status = status;
  r.res = res;
  r.wake = null;
  save(r);
};
const activity = (ws: string, kind: string, r: Row) =>
  !!get('SELECT 1 FROM activity WHERE ws=? AND kind=? AND prospect=? AND at>=?', ws, kind, r.prospect, r.started || 0);
const lastIn = (ws: string, pid: string) =>
  get(
    'SELECT m.text,c.ch,c.id FROM msgs m JOIN convs c ON c.id=m.conv WHERE c.ws=? AND c.prospect=? AND m.side=0 ORDER BY m.at DESC',
    ws,
    pid,
  );
const MSG: Record<string, string> = { email: 'Email', wa: 'WhatsApp', tt: 'TikTok', ig: 'Instagram' };

/** Answers someone who has just written, and never lets a channel's reply window close while waiting for working hours. */
function cannotWait(ws: string, pid: string, ch: string, now: number, until: number) {
  const at = get('SELECT MAX(last_in) t FROM convs WHERE ws=? AND prospect=? AND ch=?', ws, pid, ch)?.t;
  return !!at && (now - at < 36e5 || (ch !== 'Email' && until >= at + WINDOW[ch]));
}
type Result = { go?: string | number; until?: number; hold?: string; stop?: string };
class Budget extends Error {}
/** Refuses to pass the automation's own daily budget or the workspace-wide limit. */
function within(a: Auto, n: number) {
  if (!n) return;
  const s = settings(a.ws);
  if (autoSpentToday(a.ws, a.id) + n > Number(a.rules.budget))
    throw new Budget('“' + a.name + '” reached its limit of ' + a.rules.budget + ' credits for today');
  if (autoSpentToday(a.ws) + n > Number(s.cap))
    throw new Budget('Automations reached your limit of ' + s.cap + ' credits for today');
}
function charge(a: Auto, r: Row, n: number, kind: any, what: string) {
  if (!n) return;
  within(a, n);
  spend(a.ws, n, { kind, what, place: a.name, auto: a.id });
  r.credits += n;
}

async function doBlock(a: Auto, r: Row, n: Node, P: Row | null): Promise<Result> {
  const ws = a.ws,
    s = settings(ws),
    v = n.v,
    now = clock.now(),
    tz = tzOf(ws);
  if (!P && !['find', 'wait', 'notify', 'hook', 'task'].includes(n.k)) return { stop: 'Nobody to work with' };
  switch (n.k) {
    case 'find': {
      if (P) return {};
      const { type, f, word, site } = readSearch(v.msg),
        want = Number(v.n) || 25,
        found = await findLive(ws, type, f, { word, site, most: want }).catch((e) => console.error('Find new leads:', e.message));
      const have = new Set(all('SELECT prospect FROM leads WHERE ws=?', ws).map((x) => x.prospect)),
        pool = all('SELECT id FROM prospects WHERE ty=? AND (ws=? OR (ws IS NULL AND ?))', type, ws, s.samples ? 1 : 0)
          .filter((x) => !have.has(x.id) && (!word || found?.ids.includes(x.id)))
          .map((x) => prospect(ws, x.id)!)
          .filter((x) => fits(x, f))
          .map((x) => ({ x, n: scoreOf(x, s.icp).n }))
          .sort((x, y) => y.n - x.n)
          .slice(0, want)
          .map((q) => q.x.id);
      if (!pool.length) return { stop: 'No new leads found' };
      charge(a, r, pool.length * (K.find.c || 0), 'find', 'Found ' + pool.length + ' new leads');
      r.credits = 0;
      saveLeads(ws, pool, a.name, { auto: a.id });
      const next = nextOf(a.graph, n.id);
      if (next) {
        enroll(a, pool, { from: next });
        all('SELECT id FROM runs WHERE auto=? AND node=? AND started IS NULL AND credits=0', a.id, next).forEach((x) =>
          run('UPDATE runs SET credits=? WHERE id=?', K.find.c || 0, x.id),
        );
      }
      return { stop: 'Found ' + pool.length + ' leads' };
    }
    case 'enrich': {
      const kinds =
          v.want === 'Phone'
            ? ['phone']
            : v.want === 'Email and phone'
              ? ['email', 'phone']
              : v.want === 'Company details'
                ? []
                : ['email'],
        need = kinds.filter((k) => !get('SELECT 1 FROM reveals WHERE ws=? AND prospect=? AND kind=?', ws, P!.id, k));
      let found = 0;
      for (const k of need) if (await lookup(P!, k as 'email')) found++;
      if (found) {
        charge(a, r, K.enrich.c!, 'enrich', 'Filled in details for ' + P!.name);
        need.forEach((k) => run('INSERT OR IGNORE INTO reveals(ws,prospect,kind) VALUES(?,?,?)', ws, P!.id, k));
        emit(ws, ['reveals']);
      }
      return {};
    }
    case 'research': {
      r.vars.research = await researchLead(ws, P!, v.msg, (n) => charge(a, r, n, 'research', 'Researched ' + P!.name));
      return {};
    }
    case 'score': {
      const sc = scoreOf(P!, s.icp).n;
      return v.min !== 'Any score' && sc <= Number(v.min) ? { stop: 'Below your fit score' } : {};
    }
    case 'email':
    case 'wa':
    case 'tt':
    case 'ig': {
      const from = windowAt(now, cityZone(P!.city, tz), a.rules.from, a.rules.to, a.rules.wk);
      if (from > now && !cannotWait(ws, P!.id, MSG[n.k], now, from)) return { until: from };
      const text = r.vars.text?.[n.id] ?? render(ws, v.msg, P!, r.vars),
        cost = K[n.k].c || 0;
      await send(ws, {
        ch: MSG[n.k],
        prospect: P!.id,
        text,
        subject: n.k === 'email' ? render(ws, v.sub || '', P!, r.vars) : undefined,
        run: r.id,
        auto: a.id,
        side: 1,
        place: a.name,
        check: () => within(a, cost),
      });
      r.credits += cost;
      return {};
    }
    case 'call': {
      const from = windowAt(now, cityZone(P!.city, tz), a.rules.from, a.rules.to, a.rules.wk);
      if (from > now) return { until: from };
      await call(ws, P!, v.msg, { run: r.id, auto: a.id, place: a.name, check: () => within(a, 10) });
      r.credits += 10;
      return {};
    }
    case 'aiw': {
      charge(a, r, 1, 'ai', 'AI wrote a message');
      r.vars.ai = await writeFor(s, ownerName(ws), P!, v.msg, r.vars.research || '');
      return {};
    }
    case 'aic': {
      const m = lastIn(ws, P!.id);
      if (!m) return {};
      charge(a, r, 1, 'ai', 'AI read a reply');
      r.vars.answer = await readFor(v.msg, m.text);
      return {};
    }
    case 'gate': {
      const next = a.graph.nodes.find((x) => x.id === nextOf(a.graph, n.id)),
        msg = next && (MSG[next.k] || next.k === 'call'),
        what = msg
          ? next.k === 'call'
            ? 'Approve the call'
            : 'Approve the ' + (next.k === 'email' ? 'email' : MSG[next.k] + ' message')
          : 'Approve the next step';
      const t = addTask(ws, {
        kind: 'Approve',
        who: P!.name,
        prospect: P!.id,
        what,
        auto: a.id,
        run: r.id,
        text: msg ? render(ws, next.v.msg || '', P!, r.vars) : 'Continue with ' + P!.name + '?',
      });
      r.vars.for = msg ? next.id : '';
      if (v.to !== 'Tasks')
        hooks.alert(ws, v.to === 'Email' ? -2 : -3, what + ' for ' + P!.name, 'Open To do in Leadyard to approve it.');
      return { hold: t };
    }
    case 'wait': {
      if (r.vars.waited === n.id) {
        delete r.vars.waited;
        return {};
      }
      r.vars.waited = n.id;
      return { until: now + (waitMs[v.for] || 864e5) };
    }
    case 'cond': {
      const m = lastIn(ws, P!.id),
        yes =
          v.q === 'They replied'
            ? !!r.replied
            : v.q === 'They opened the email'
              ? activity(ws, 'open', r) || activity(ws, 'click', r)
              : v.q === 'They clicked a link'
                ? activity(ws, 'click', r)
                : v.q === 'They have a phone number'
                  ? !!P!.phone
                  : v.q === 'They have no website'
                    ? P!.site === 'No website'
                    : v.q === 'AI thinks they are interested'
                      ? !!m &&
                        (r.vars.answer
                          ? /interest/i.test(r.vars.answer) && !/not/i.test(r.vars.answer)
                          : await isInterested(m.text))
                      : scoreOf(P!, s.icp).n > 70;
      return { go: yes ? 'y' : 'n' };
    }
    case 'ab': {
      const side = pickVariant(a, n);
      r.vars.ab = { ...(r.vars.ab || {}), [n.id]: side };
      return { go: side };
    }
    case 'save':
      setStatus(ws, P!.id, v.to);
      return {};
    case 'task':
      addTask(ws, {
        kind: 'Call',
        who: P?.name || 'You',
        prospect: P?.id,
        what: P ? render(ws, v.msg, P, r.vars) : v.msg,
        auto: a.id,
        text: P
          ? [
              subOf(P),
              P.phone && get("SELECT 1 FROM reveals WHERE ws=? AND prospect=? AND kind='phone'", ws, P.id) ? P.phone : '',
              r.vars.research,
            ]
              .filter(Boolean)
              .join('\n')
          : '',
      });
      return {};
    case 'deal':
      addDeal(ws, P!.name, P!.id, v.to, 'Opened by ' + a.name);
      return {};
    case 'book': {
      const c = lastIn(ws, P!.id),
        slots = await freeSlots(ws, v.len);
      if (!slots.length) throw new CannotSend('person', 'No free time in your calendar');
      const m = await send(ws, {
        ch: c?.ch && c.ch !== 'Phone' ? c.ch : 'Email',
        prospect: P!.id,
        text: offerText(slots, tz),
        subject: 'A time to talk',
        run: r.id,
        auto: a.id,
        side: 1,
        place: a.name,
      });
      run('UPDATE convs SET offer=? WHERE id=?', JSON.stringify({ slots, len: v.len }), m.conv);
      return {};
    }
    case 'sheet':
      await addRow(ws, v.msg, [
        P!.name,
        subOf(P!),
        P!.city || '',
        get("SELECT 1 FROM reveals WHERE ws=? AND prospect=? AND kind='email'", ws, P!.id) ? P!.email : '',
        lead(ws, P!.id)?.status || '',
        new Date(now).toISOString(),
      ]);
      return {};
    case 'hook': {
      const q = await safeFetch(v.msg, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          automation: a.name,
          lead: P && { id: P.id, name: P.name, type: P.ty, city: P.city, industry: P.ind, status: lead(ws, P.id)?.status },
        }),
      });
      if (q.status >= 400) throw new Error('The webhook answered ' + q.status);
      return {};
    }
    case 'notify':
      hooks.alert(
        ws,
        v.to === 'Email' ? -2 : v.to === 'WhatsApp' ? -3 : -1,
        a.name,
        P ? P.name + (r.replied ? ' replied.' : ' reached this step.') : 'The schedule ran.',
      );
      return {};
  }
  return {};
}
/** Splits leads evenly, then sends everyone to the better version once 100 leads have been through. */
export function pickVariant(a: Auto, n: Node): 'a' | 'b' {
  const rs = all(
      "SELECT r.prospect,r.replied,json_extract(r.vars,'$.ab.'||?) side,r.started FROM runs r WHERE r.auto=? AND side IS NOT NULL",
      n.id,
      a.id,
    ),
    of = (x: string) => rs.filter((q) => q.side === x);
  if (rs.length < 100) return of('a').length <= of('b').length ? 'a' : 'b';
  const rate = (x: string) => {
    const L = of(x);
    return L.length
      ? L.filter((q) =>
          n.v.win === 'Most opens'
            ? activity(a.ws, 'open', q)
            : n.v.win === 'Most meetings'
              ? activity(a.ws, 'meeting', q)
              : q.replied,
        ).length / L.length
      : 0;
  };
  return rate('a') >= rate('b') ? 'a' : 'b';
}
/** Reads a lead's website and writes a note. Charges only when the note is new. */
export async function researchLead(ws: string, P: Row, question: string, pay: (n: number) => void): Promise<string> {
  const old = get('SELECT text FROM research WHERE ws=? AND prospect=?', ws, P.id);
  if (old) return old.text;
  const site = P.url && !P.url.includes('.example') ? await readSite(P.url) : null;
  const note = await aiResearch(P, question, site ? pageText(site.html) : '', site ? siteFacts(site) : []);
  pay(3);
  run('INSERT OR REPLACE INTO research(ws,prospect,text) VALUES(?,?,?)', ws, P.id, note);
  emit(ws, ['reveals']);
  return note;
}

function pause(a: Auto, r: Row, why: string, until: number, tell: boolean) {
  r.status = 'waiting';
  r.wake = until;
  r.res = why;
  save(r);
  if (tell && !get('SELECT 1 FROM autos WHERE id=? AND warned>=?', a.id, dayStart(clock.now(), tzOf(a.ws)))) {
    run('UPDATE autos SET warned=? WHERE id=?', clock.now(), a.id);
    hooks.alert(a.ws, 3, '“' + a.name + '” is paused', why + '.');
  }
}
/** Moves one run forward until it has to wait or is finished. */
export async function advance(rid: string): Promise<void> {
  const ws = get('SELECT ws FROM runs WHERE id=?', rid)?.ws;
  if (ws && !paused(ws)) await working(ws, () => step(rid));
}
async function step(rid: string): Promise<void> {
  if (!claim('run:' + rid)) return;
  try {
    const r = get('SELECT * FROM runs WHERE id=?', rid);
    if (!r || !['active', 'waiting'].includes(r.status)) return;
    r.vars = JSON.parse(r.vars);
    const a = auto(r.auto);
    if (!a || !a.live) return;
    const now = clock.now();
    if (!r.started) {
      const n = get('SELECT COUNT(*) n FROM runs WHERE auto=? AND started>=?', a.id, dayStart(now, tzOf(a.ws)))!.n;
      if (n >= Number(a.rules.cap) && r.prospect) {
        r.wake = at(now, tzOf(a.ws), 0, 5, 1);
        r.res = 'Waiting for its turn';
        save(r);
        return;
      }
      r.started = now;
      run('UPDATE runs SET started=? WHERE id=?', now, r.id);
    }
    r.status = 'active';
    r.res = '';
    for (let i = 0; i < 60; i++) {
      const n = a.graph.nodes.find((x) => x.id === r.node);
      if (!n) return finish(r, r.replied ? 'Replied' : activity(a.ws, 'open', r) ? 'Opened, no reply' : 'Finished');
      const P = prospect(a.ws, r.prospect);
      let out: Result;
      if (r.vars.at !== n.id) {
        hit(a.id, n.id);
        r.vars.at = n.id;
      }
      try {
        out = await doBlock(a, r, n, P);
      } catch (e) {
        if (e instanceof Budget) return pause(a, r, e.message, dayStart(now, tzOf(a.ws), 1), true);
        if (e instanceof NoCredits) return pause(a, r, 'You are out of credits', now + 36e5, true);
        if (e instanceof CannotSend) {
          if (e.kind === 'later') return pause(a, r, e.message, e.until!, false);
          if (e.kind === 'setup') return pause(a, r, e.message, now + 36e5, true);
          if (e.kind === 'person') {
            addTask(a.ws, {
              kind: n.k === 'call' ? 'Call' : n.k === 'wa' ? 'WhatsApp' : 'Email',
              who: P!.name,
              prospect: P!.id,
              what: e.message,
              auto: a.id,
              text: render(a.ws, n.v.msg || '', P!, r.vars),
            });
            out = {};
          } else {
            log(a.ws, r.prospect, 'Skipped ' + K[n.k].name.toLowerCase() + ': ' + e.message, '#CFC9DC');
            out = {};
          }
        } else {
          r.vars.tries = (r.vars.tries || 0) + 1;
          const m = e instanceof Error ? e.message : String(e);
          if (r.vars.tries < 5) return pause(a, r, m, now + r.vars.tries * 10 * 6e4, false);
          finish(r, 'Stopped: ' + m, 'error');
          pauseAlert(a, m);
          return;
        }
      }
      delete r.vars.tries;
      // A reply can arrive while a message is being written. It wins.
      const fresh = get('SELECT status,replied FROM runs WHERE id=?', rid)!;
      if (fresh.status === 'stopped') return;
      r.replied = fresh.replied;
      if (out.stop) return finish(r, out.stop);
      if (out.until) {
        r.status = 'waiting';
        r.wake = out.until;
        return void save(r);
      }
      if (out.hold) {
        r.status = 'waiting';
        r.wake = null;
        r.vars.task = out.hold;
        r.res = 'Waiting for you';
        return void save(r);
      }
      r.node = nextOf(a.graph, n.id, out.go ?? portsOf(n.k)[0]);
      save(r);
    }
  } finally {
    unclaim('run:' + rid);
    const w = get('SELECT ws FROM runs WHERE id=?', rid);
    if (w) emit(w.ws, ['autos']);
  }
}
const pauseAlert = (a: Auto, m: string) => {
  if (!get('SELECT 1 FROM autos WHERE id=? AND warned>=?', a.id, clock.now() - 864e5)) {
    run('UPDATE autos SET warned=? WHERE id=?', clock.now(), a.id);
    hooks.alert(a.ws, 3, '“' + a.name + '” needs a fix', m);
  }
};

/** The person approved a step. Their edits replace the message that was going to be sent. */
export async function approve(rid: string, text: string) {
  const r = get('SELECT * FROM runs WHERE id=?', rid),
    a = r && auto(r.auto);
  if (!r || !a || r.status !== 'waiting') return false;
  const v = JSON.parse(r.vars);
  if (v.for) v.text = { ...(v.text || {}), [v.for]: text };
  delete v.task;
  run(
    'UPDATE runs SET vars=?, node=?, wake=?, res=? WHERE id=?',
    JSON.stringify(v),
    nextOf(a.graph, r.node),
    clock.now(),
    '',
    rid,
  );
  await advance(rid);
  return true;
}
/** A lead wrote back: take the "They replied" path if there is one, or stop so a person can answer. */
export async function onReply(ws: string, pid: string, stopAll: boolean) {
  for (const r of all("SELECT * FROM runs WHERE ws=? AND prospect=? AND status IN ('active','waiting')", ws, pid)) {
    run('UPDATE runs SET replied=1 WHERE id=?', r.id);
    const a = auto(r.auto);
    if (!a) continue;
    if (stopAll) {
      run("UPDATE runs SET status='stopped', res='Asked to stop', wake=NULL WHERE id=?", r.id);
      continue;
    }
    let node: string | null = r.node,
      found: string | null = null;
    for (let i = 0; node && i < 30; i++) {
      const n: Node | undefined = a.graph.nodes.find((x) => x.id === node);
      if (!n) break;
      if (n.k === 'cond' && n.v.q === 'They replied') {
        found = n.id;
        break;
      }
      if (portsOf(n.k).length > 1 || (MSG[n.k] && n.id !== r.node)) break;
      node = nextOf(a.graph, n.id);
    }
    if (found) {
      const v = JSON.parse(r.vars);
      delete v.waited;
      run('UPDATE runs SET node=?, wake=?, status=?, vars=? WHERE id=?', found, clock.now(), 'waiting', JSON.stringify(v), r.id);
      await advance(r.id);
    } else if (a.rules.stop && r.started) run("UPDATE runs SET status='stopped', res='Replied', wake=NULL WHERE id=?", r.id);
  }
  emit(ws, ['autos']);
}
/** Switches an automation on or off. Refuses to start one that is not ready. */
export function setLive(a: Auto, on: boolean) {
  if (on) {
    const p = problems(a);
    if (p.length) throw new Error(p[0].text + ' before turning this on.');
    const plan = planOf(a.ws);
    if (get('SELECT COUNT(*) n FROM autos WHERE ws=? AND live=1 AND id<>?', a.ws, a.id)!.n >= plan.autos)
      throw new Error(
        `The ${plan.name} plan runs ${plan.autos} automations at a time. Turn one off first, or change your plan in Settings.`,
      );
  }
  const t = a.graph.nodes.find((n) => n.k === 'tTime'),
    now = clock.now();
  run(
    'UPDATE autos SET live=?, tick_at=?, warned=0 WHERE id=?',
    on ? 1 : 0,
    on && t ? nextSchedule(t.v.every, now, tzOf(a.ws)) : now,
    a.id,
  );
  emit(a.ws, ['autos']);
}
let ticking = false;
/** One pass over everything that is due. Called every few seconds, and directly by tests. */
export async function tick(end = Infinity) {
  if (ticking) return;
  ticking = true;
  try {
    const now = clock.now();
    for (const x of all(
      'SELECT a.id FROM autos a JOIN workspaces w ON w.id=a.ws WHERE a.live=1 AND a.tick_at<=? AND w.paused IS NULL',
      now,
    )) {
      const a = auto(x.id)!,
        t = a.graph.nodes.find((n) => K[n.k].g === 0);
      if (!t) continue;
      if (t.k === 'tTime') {
        run('UPDATE autos SET tick_at=? WHERE id=?', nextSchedule(t.v.every, now, tzOf(a.ws)), a.id);
        enroll(a, [null], { again: true });
      } else if (t.k === 'tSig') {
        const since = get('SELECT tick_at FROM autos WHERE id=?', a.id)!.tick_at,
          s = settings(a.ws);
        run('UPDATE autos SET tick_at=? WHERE id=?', now + 6e4, a.id);
        const hot = all(
          'SELECT id FROM prospects WHERE ws=? AND sig IS NOT NULL AND sig_at>=? AND sig_at<=? UNION SELECT prospect FROM signals WHERE ws=? AND at>=? AND at<=?',
          a.ws,
          since - 6e4,
          now,
          a.ws,
          since - 6e4,
          now,
        )
          .map((q) => prospect(a.ws, q.id)!)
          .filter((q) => q && (t.v.sig === 'Any signal' || q.sig === t.v.sig) && scoreOf(q, s.icp).n >= 55)
          .map((q) => q.id);
        if (hot.length) {
          saveLeads(a.ws, hot, 'Ready to buy', { auto: a.id });
          enroll(a, hot);
        }
      }
    }
    const due = all(
      "SELECT r.id FROM runs r JOIN autos a ON a.id=r.auto JOIN workspaces w ON w.id=a.ws WHERE a.live=1 AND w.paused IS NULL AND r.status IN ('waiting','active') AND r.wake<=? ORDER BY r.wake LIMIT 200",
      now,
    ).map((x) => x.id);
    const next = () => (Date.now() < end ? due.shift() : undefined);
    await together(
      Array.from({ length: Math.min(6, due.length) }, () => async () => {
        for (let i = next(); i; i = next()) await advance(i).catch((e) => console.error('Run failed:', e));
      }),
    );
  } finally {
    ticking = false;
  }
}
