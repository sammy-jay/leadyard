import { SECTION } from '../../shared/sections.ts';
import type { App } from '../App';
import { ctx, icpPicks } from './ctx';
import { saveFile } from '../api';
import { APPS, plural, subOf, tier } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';
import { ago } from '../format';
import { TIMEZONES } from '../../shared/time.ts';
import { PLANS, planCredits } from '../../shared/plans.ts';
import type { PlanId } from '../../shared/plans.ts';

/** Turns two-step sign-in on or off, always with a code from the person's own phone. */
async function twoStep(app: App) {
  const done = (on: boolean) => async (v: Row) => {
    try {
      await app.api('POST', on ? '/2fa/on' : '/2fa/off', { code: v.code });
      app.refresh(['settings']);
      app.say(on ? 'Two-step sign-in is on' : 'Two-step sign-in is off');
    } catch (e) {
      return (e as Error).message;
    }
  };
  if (app.state.cfg.two)
    return app.dialog({
      title: 'Turn off two-step sign-in',
      fields: [{ k: 'code', name: 'Code from your app' }],
      yes: 'Turn off',
      go: done(false),
    });
  try {
    const r = await app.api('POST', '/2fa/start');
    app.dialog({
      title: 'Turn on two-step sign-in',
      text: 'Scan this with an authenticator app, then type the 6 numbers it shows.',
      image: r.qr,
      copy: r.secret,
      fields: [{ k: 'code', name: 'Code from your app' }],
      yes: 'Turn on',
      go: done(true),
    });
  } catch (e) {
    app.fail(e);
  }
}
/** The row about the plan, with what will change and when. */
function plan(app: App) {
  const p = app.state.plan as { id: PlanId; next: PlanId | null; on: string },
    name = PLANS[p.id].name,
    owner = app.state.user.role === 'Owner';
  return {
    planText:
      name +
      ', ' +
      planCredits(p.id) +
      '.' +
      (p.next === 'free'
        ? ' It ends on ' + p.on + '.'
        : p.next
          ? ' You move to ' + PLANS[p.next].name + ' on ' + p.on + '.'
          : ''),
    owner,
    canStop: owner && p.id !== 'free' && !p.next,
    canStay: owner && !!p.next,
    stay: 'Keep ' + name,
    keepPlan: () => void app.choosePlan(p.id).then((m) => m && app.say(m)),
    stopPlan: () =>
      app.dialog({
        title: 'Cancel your plan?',
        text:
          name +
          ' stays on until ' +
          p.on +
          ', then you move to Free. You keep your leads and can download them. Free is for 1 person and runs 2 automations at a time.',
        yes: 'Cancel plan',
        no: 'Keep ' + name,
        go: () => app.choosePlan('free'),
      }),
  };
}
export function settings(app: App) {
  const { s, set, go, chip, saved, appRow } = ctx(app);
  const c = s.cfg,
    put = (k: string) => (e) => app.save({ cfg: { [k]: e.target.value } }),
    sw = (k) => ({ [k + 'T']: c[k] ? '#1B1726' : '#8B94A5', [k + 'J']: c[k] ? 'flex-end' : 'flex-start' }),
    out: Row = { g: { ...c, ...sw('warm'), ...sw('track'), ...sw('two') } };
  ['name', 'email', 'biz', 'cur', 'tz', 'sign', 'ban', 'day', 'unsub', 'never', 'hook', 'idle', 'keep'].forEach((k) => {
    out['g_' + k] = put(k);
  });
  ['warm', 'track', 'two'].forEach((k) => {
    out['g_' + k] = k === 'two' ? () => twoStep(app) : () => app.save({ cfg: { [k]: !c[k] } });
  });
  const mate = (m: Row, o: Row) => {
    set({ team: app.state.team.map((x: Row) => (x.id === m.id ? { ...x, ...o } : x)) });
    void app.send('PATCH', '/team/' + m.id, o, ['team']);
  };
  const SEC = [
    ['profile', 'You and your business'],
    ['team', 'Team'],
    ['customer', 'Ideal customer'],
    ['voice', 'How AI writes'],
    ['conn', 'Connected apps'],
    ['sending', 'Sending rules'],
    ['alerts', 'Alerts'],
    ['api', 'API and webhooks'],
    ['safe', 'Privacy and sign-in'],
  ];
  SEC.forEach(([k]) => {
    out['s_' + k] = s.sec === k;
  });
  // Only a server on this person's own computer says where it keeps things.
  out.kept = s.server.db && s.user.role === 'Owner' ? s.server.db : null;
  const best =
      s.sec === 'customer'
        ? app
            .everyone()
            .map((r) => ({ r, n: app.score(r).n }))
            .sort((a, b) => b.n - a.n)
            .slice(0, 5)
        : [],
    pv = app.data('biz').find((r) => r.site === 'No website' && r._rate >= 4.5) || {
      id: '',
      ty: 'biz',
      name: 'Golden Kitchen',
      site: 'No website',
      _rate: 4.6,
      rate: '4.6 (210)',
      ind: 'Restaurants',
      city: 'Lagos',
    },
    ban = c.ban
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
  let msg = app.draftFor(pv, s.tone, 'Email');
  ban.forEach((w) => {
    msg = msg.split(w).join('…');
  });
  return Object.assign(out, {
    sec: s.sec as string,
    setSec: (e) => set({ sec: e.target.value }),
    secs: SEC.map(([k, n]) => ({
      k,
      name: n,
      cur: s.sec === k ? ('page' as const) : undefined,
      w: s.sec === k ? 600 : 500,
      bg: s.sec === k ? SECTION.account : 'transparent',
      go: () => set({ sec: k }),
    })),
    zones: TIMEZONES,
    ...plan(app),
    signOut: () => void app.signOut(),
    sell: s.sell,
    setSell: (e) => app.save({ sell: e.target.value }),
    example: s.example,
    setExample: (e) => app.save({ example: e.target.value }),
    inv: s.inv,
    setInv: (e) => set({ inv: e.target.value }),
    invite: (e) => {
      e.preventDefault();
      const m = s.inv.trim();
      if (!m) return;
      void app.send('POST', '/team', { email: m }).then((r) => {
        if (!r) return;
        set({ inv: '' });
        if (r.link)
          app.dialog({
            title: 'Send them this link',
            text: 'The invitation could not be sent by email. Share this link yourself. It works for 7 days.',
            copy: r.link,
            no: 'Done',
          });
        else app.say('Invitation sent to ' + m);
      });
    },
    team: s.team.map((m, i) => ({
      ...app.av(m.name),
      ...m,
      rad: '50%',
      own: i === 0,
      btn: i ? 'Remove' : 'You',
      ra: 'What ' + m.name + ' can do',
      ca: 'Credit limit for ' + m.name,
      setRole: (e) => mate(m, { role: e.target.value }),
      setCap: (e) => mate(m, { cap: e.target.value }),
      cut: () =>
        app.dialog({
          title: 'Remove ' + m.name + '?',
          text: 'They can no longer open this workspace.',
          yes: 'Remove',
          go: async () => {
            await app.send('DELETE', '/team/' + m.id, {}, ['team']);
          },
        }),
    })),
    ...icpPicks(app),
    top: best.map(({ r, n }) => {
      const t = tier(n);
      return { ...app.av(r.name), name: r.name, sub: subOf(r), n, sbg: t[1], sink: t[2] };
    }),
    tones: ['Friendly', 'Formal', 'Short'].map((t) =>
      chip(t, s.tone === t, () => {
        app.save({ tone: t });
        set({ draft: null });
      }),
    ),
    pvName: pv.name,
    preview: msg,
    cgs: ['Email', 'Messaging', 'Calls', 'Tools'].map((g) => ({ name: g, items: APPS.filter((a) => a[2] === g).map(appRow) })),
    noN: plural(c.never.split('\n').filter((x) => x.trim()).length, 'address').replace('addresss', 'addresses'),
    matrix: [
      'Someone replies',
      'A strong lead shows a signal',
      'A task is due',
      'An automation stops working',
      'Credits are running low',
      'Weekly summary',
    ].map((n, i) => ({
      name: n,
      on: ['in the app', 'by email', 'on WhatsApp'].map((w, j) => ({
        on: !!s.mx[i][j],
        aria: n + ', ' + w,
        flip: () => app.save({ mx: { ...s.mx, [i]: s.mx[i].map((x, q) => (q === j ? +!x : x)) } }),
      })),
    })),
    keys: s.keys.map((k) => ({
      ...k,
      used: k.used ? ago(k.used, { clock: true }) : 'Never',
      cut: () => {
        void app.send('DELETE', '/keys/' + k.id, {}, ['keys']).then((r) => r && app.say(k.name + ' can no longer connect'));
      },
    })),
    newKey: () => {
      void app
        .send('POST', '/keys')
        .then(
          (r) =>
            r &&
            app.dialog({ title: 'Your new API key', text: 'Copy it now. You will not see it again.', copy: r.key, no: 'Done' }),
        );
    },
    evs: ['New lead saved', 'Lead replied', 'Meeting booked', 'Deal won', 'Credits low'].map((n) => {
      const on = s.evs.includes(n);
      return chip(n, on, () => app.save({ evs: on ? s.evs.filter((x) => x !== n) : [...s.evs, n] }));
    }),
    ping: async () => {
      if (!c.hook.trim()) return app.say('Add an address first');
      await app.flush('settings');
      const r = await app.send('POST', '/hook/ping');
      if (r) app.say(c.hook.trim() + ' answered ' + r.status);
    },
    dl: async () => {
      if (app.props.sample) return app.say('This is a sample. Start free to download your own data.');
      app.say('Preparing your file…');
      const r = await fetch('/api/app/export.zip');
      if (r.ok) {
        saveFile(await r.blob(), 'leadyard-export.zip');
        app.say('Your file is ready');
      } else app.say((await r.json().catch(() => ({}))).error || 'The file could not be made. Try again.');
    },
  });
}
export type SettingsVM = ReturnType<typeof settings>;
