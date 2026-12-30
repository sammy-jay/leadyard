// Work that happens without anyone clicking: automations, incoming email, alerts, clean-up.
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { all, clock, get, run } from './db.ts';
import { open, seal } from './crypto.ts';
import { tick } from './engine.ts';
import { accessToken } from './google.ts';
import { receive, whose } from './inbound.ts';
import { renew } from './billing.ts';
import { sweep } from './payments.ts';
import { findLive, recheck } from './sources.ts';
import { at, local } from '../shared/time.ts';
import { emit, hooks, patchSettings, prospect, settings, tzOf } from './workspace.ts';
import { SLICES } from './slices.ts';
import { dropUnconfirmed } from './auth.ts';
import { down } from './store.ts';
import { away, claim, sharing, together, turn, unclaim } from './turns.ts';
import { fresh } from './share.ts';
import { working } from './usage.ts';
import { resend } from './mail.ts';
import { fits, plural, scoreOf, SIGTXT } from '../shared/leads.ts';

/** Removes the quoted history and signature-of-previous-mail from a reply. */
export const freshText = (t: string) => {
  const L = t.replace(/\r/g, '').split('\n'),
    cut = L.findIndex(
      (l) =>
        /^\s*>/.test(l) ||
        /^On .{5,200}wrote:\s*$/.test(l) ||
        /^-{2,}\s*Original Message/i.test(l) ||
        /^_{10,}$/.test(l) ||
        /^From: .+@/.test(l),
    );
  const two = L.findIndex((l, i) => /^On .{5,}/.test(l) && /wrote:\s*$/.test(L[i + 1] || ''));
  const end = [cut, two].filter((x) => x > 0);
  return (end.length ? L.slice(0, Math.min(...end)) : L).join('\n').trim() || t.trim();
};

/** Reads new mail in one mailbox. Only messages from saved leads are kept. Everything else is ignored. */
export async function pollMail(ws: string) {
  const c = get("SELECT * FROM conns WHERE ws=? AND app='gm' AND mode='live'", ws);
  if (!c) return;
  const cfg = open(c.config);
  if (!cfg.imap && !cfg.refresh) return;
  if (!claim('mail:' + ws)) return;
  let im: ImapFlow | undefined;
  try {
    im = new ImapFlow({
      host: cfg.imap || 'imap.gmail.com',
      port: Number(cfg.imapPort || 993),
      secure: Number(cfg.imapPort || 993) === 993,
      auth: cfg.refresh ? { user: cfg.user, accessToken: await accessToken(ws, 'gm') } : { user: cfg.user, pass: cfg.pass },
      logger: false,
      connectionTimeout: 15000,
      socketTimeout: 60000,
    });
    im.on('error', () => {});
    const box_ = im;
    const lock = await away(async () => {
      await box_.connect();
      return box_.getMailboxLock('INBOX');
    });
    try {
      const box = im.mailbox as { uidNext: number; uidValidity: bigint },
        valid = String(box.uidValidity),
        from = cfg.valid === valid ? cfg.uid : box.uidNext,
        got: { uid: number; from: string }[] = [];
      if (from < box.uidNext)
        await away(async () => {
          for await (const m of box_.fetch(from + ':*', { uid: true, envelope: true }, { uid: true })) {
            const a = m.envelope?.from?.[0]?.address;
            if (m.uid >= from && a) got.push({ uid: m.uid, from: a });
          }
        });
      for (const g of got) {
        if (
          !whose(ws, 'Email', g.from) &&
          !get("SELECT 1 FROM convs WHERE ws=? AND ch='Email' AND lower(addr)=lower(?)", ws, g.from)
        )
          continue;
        const f = await away(() => box_.fetchOne(String(g.uid), { source: true }, { uid: true }));
        if (!f || !f.source) continue;
        const p = await simpleParser(f.source);
        if (/auto-(replied|generated)/i.test(String(p.headers.get('auto-submitted') || ''))) continue;
        await receive(ws, {
          ch: 'Email',
          addr: g.from,
          name: p.from?.value[0]?.name,
          text: freshText(p.text || ''),
          subject: p.subject,
          ext: p.messageId || undefined,
        });
      }
      const fresh = get("SELECT config FROM conns WHERE ws=? AND app='gm'", ws);
      if (fresh)
        run(
          "UPDATE conns SET config=?, error=NULL WHERE ws=? AND app='gm'",
          seal({ ...open<any>(fresh.config), uid: box.uidNext, valid }),
          ws,
        );
    } finally {
      lock.release();
    }
    await away(() => box_.logout());
    if (c.error) emit(ws, ['conn']);
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    if (!c.error) {
      run("UPDATE conns SET error=? WHERE ws=? AND app='gm'", m.slice(0, 200), ws);
      hooks.alert(ws, 3, 'Email could not be read', m);
      emit(ws, ['conn']);
    }
    im?.close();
  } finally {
    unclaim('mail:' + ws);
  }
}

/** Once a minute, for one workspace. */
export async function minute(ws: string) {
  const now = clock.now(),
    s = settings(ws),
    tz = tzOf(ws),
    since = s.sigAt || now;
  const due = all('SELECT id,what,who FROM tasks WHERE ws=? AND done IS NULL AND told=0 AND due<=?', ws, now);
  if (due.length) {
    run('UPDATE tasks SET told=1 WHERE ws=? AND done IS NULL AND due<=?', ws, now);
    hooks.alert(
      ws,
      2,
      due.length === 1 ? due[0].what + ': ' + due[0].who : plural(due.length, 'task') + ' need you today',
      due.map((t) => t.who + ': ' + t.what).join('\n'),
    );
    emit(ws, ['tasks']);
  }
  const hot = all(
    'SELECT id FROM prospects WHERE ws=? AND sig IS NOT NULL AND sig_at>? AND sig_at<=? UNION SELECT prospect FROM signals WHERE ws=? AND at>? AND at<=?',
    ws,
    since,
    now,
    ws,
    since,
    now,
  )
    .map((x) => prospect(ws, x.id)!)
    .filter((r) => r && s.alerts[r.sig] && (scoreOf(r, s.icp).n >= 75 || s.watch.includes(r.comp || r.name)));
  if (hot.length)
    hooks.alert(
      ws,
      1,
      hot.length === 1 ? hot[0].name + ' ' + SIGTXT[hot[0].sig] : plural(hot.length, 'strong lead') + ' ready to buy',
      hot.map((r) => r.name + ' ' + SIGTXT[r.sig]).join('\n'),
    );
  const daily = !s.checkAt || s.checkAt < now,
    weekly = !s.sumAt || s.sumAt < now,
    next = (d: number) => {
      let t = at(now, tz, 8, 0, d);
      if (t <= now) t = at(now, tz, 8, 0, d + (d ? 7 : 1));
      return t;
    };
  if (weekly && s.sumAt) {
    const w = SLICES.stats(ws, {}).stats.per[7],
      n = (k: string) => w.reduce((t: number, x: any) => t + x[k], 0);
    hooks.alert(
      ws,
      5,
      'Your week in Leadyard',
      `Messages sent: ${n('sent')}\nReplies: ${n('replies')}\nMeetings: ${n('meetings')}\nCredits used by channels: ${n('credits')}\nMeetings this month: ${SLICES.stats(ws, {}).stats.month} of ${s.mgoal}`,
    );
  }
  patchSettings(ws, (x) => {
    x.sigAt = now;
    if (daily) x.checkAt = next(0);
    if (weekly) x.sumAt = next((8 - local(now, tz).wd) % 7);
  });
  if (daily && s.checkAt) await day(ws);
}
/** Once a day: clean up, look again at websites we follow, and run saved searches that have alerts. */
export async function day(ws: string) {
  const now = clock.now(),
    s = settings(ws),
    keep = ({ 'After 1 year': 365, 'After 2 years': 730 } as Record<string, number>)[s.cfg.keep];
  if (keep) {
    const cut = now - keep * 864e5,
      n = run("DELETE FROM leads WHERE ws=? AND touched<? AND status NOT IN ('Customer','Meeting')", ws, cut).changes;
    if (n) {
      run('DELETE FROM convs WHERE ws=? AND updated<? AND prospect NOT IN (SELECT prospect FROM leads WHERE ws=?)', ws, cut, ws);
      run('DELETE FROM events WHERE ws=? AND prospect NOT IN (SELECT prospect FROM leads WHERE ws=?)', ws, ws);
      emit(ws, ['leads', 'convs']);
    }
  }
  await recheck(ws, s.watch).catch((e) => console.error('Recheck:', e.message));
  for (const q of all('SELECT * FROM searches WHERE ws=? AND alert=1', ws)) {
    const f = JSON.parse(q.f);
    const live =
      q.type === 'biz' &&
      (await findLive(ws, q.type, f, { word: q.word || '' }).catch((e) => console.error('Saved search:', e.message)));
    const n = all('SELECT id FROM prospects WHERE ws=? AND ty=? AND created>?', ws, q.type, q.checked).filter(
      (x) => fits(prospect(ws, x.id)!, f) && (!q.word || !!(live && live.ids.includes(x.id))),
    ).length;
    run('UPDATE searches SET checked=? WHERE id=?', now, q.id);
    if (n) {
      const t = plural(n, 'new lead') + ' for “' + q.name + '”';
      hooks.alert(ws, -1, t, '');
      hooks.alert(ws, -2, t, 'Open Search, then Saved searches, then “' + q.name + '” to see them.');
      emit(ws, ['catalog']);
    }
  }
}
/** Everything that has to happen by itself: how often, and what for. `need` only looks, so that nothing is done for nothing. */
const JOBS: { name: string; ms: number; need?: () => unknown; run: (end?: number) => Promise<unknown> }[] = [
  {
    name: 'tick',
    ms: 4000,
    need: () =>
      get(
        `SELECT 1 FROM autos a JOIN workspaces w ON w.id=a.ws WHERE a.live=1 AND w.paused IS NULL AND (a.tick_at<=?1
           OR EXISTS(SELECT 1 FROM runs r WHERE r.auto=a.id AND r.status IN ('waiting','active') AND r.wake<=?1))`,
        clock.now(),
      ),
    run: tick,
  },
  { name: 'minute', ms: 60e3, run: () => each(minute) },
  {
    name: 'mail',
    ms: 60e3,
    need: () => get("SELECT 1 FROM conns WHERE app='gm' AND mode='live'"),
    run: () =>
      together(
        all(
          "SELECT c.ws FROM conns c JOIN workspaces w ON w.id=c.ws WHERE c.app='gm' AND c.mode='live' AND w.paused IS NULL",
        ).map((x) => () => pollMail(x.ws).catch(() => {})),
      ),
  },
  { name: 'resend', ms: 60e3, need: () => get('SELECT 1 FROM mails WHERE next_at<=?', clock.now()), run: resend },
  { name: 'sweep', ms: 300e3, need: () => get("SELECT 1 FROM payments WHERE status='pending'"), run: sweep },
  { name: 'renew', ms: 300e3, need: () => get("SELECT 1 FROM workspaces WHERE plan<>'free'"), run: renew },
  {
    name: 'clean',
    ms: 36e5,
    run: async () => {
      run('DELETE FROM tokens WHERE exp<?', Date.now());
      run('DELETE FROM sessions WHERE seen<?', Date.now() - 40 * 864e5);
      run('DELETE FROM limits WHERE until<?', Date.now());
      run("DELETE FROM claims WHERE until<? AND id NOT LIKE 'job:%'", Date.now());
      dropUnconfirmed(Date.now() - 7 * 864e5);
    },
  },
];
const each = async (f: (ws: string) => Promise<void>) => {
  for (const w of all('SELECT id FROM workspaces WHERE paused IS NULL'))
    await working(w.id, () => f(w.id)).catch((e) => console.error('Background job:', e));
};
const waits = (name: string) => get('SELECT 1 FROM claims WHERE id=? AND until>?', name, Date.now());
let again = 0;
/** Does what is due, once, whichever server gets there first. For when several share the database. */
export async function due() {
  if (!sharing() || Date.now() < again) return;
  again = Date.now() + 3000;
  const L = JOBS.filter((j) => !waits('job:' + j.name) && (!j.need || j.need())),
    // Vercel stops a request after five minutes. What is left then is for the next time.
    end = Date.now() + 200e3;
  if (!L.length || waits('jobs') || !(await turn(async () => claim('jobs', 330e3)))) return;
  try {
    for (const j of L)
      if (Date.now() < end && (await turn(async () => claim('job:' + j.name, j.ms))))
        await turn(() => j.run(end)).catch((e) => console.error('Background job:', e));
  } finally {
    await turn(async () => unclaim('jobs'));
  }
}
/** Keeps doing the work for as long as this server runs. */
export function start() {
  if (sharing()) {
    let on = false;
    const t = setInterval(() => {
      if (on) return;
      on = true;
      fresh()
        .then(due)
        .catch((e) => console.error('Background job:', e))
        .finally(() => {
          on = false;
        });
    }, 4000);
    return () => clearInterval(t);
  }
  const T = JOBS.map((j) => {
    let on = false;
    return setInterval(() => {
      if (on || down()) return; // Never send anything we could not write down.
      on = true;
      j.run()
        .catch((e) => console.error('Background job:', e))
        .finally(() => {
          on = false;
        });
    }, j.ms);
  });
  return () => T.forEach(clearInterval);
}
