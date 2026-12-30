import type { App } from '../App';
import { ctx } from './ctx';
import type { EmptyInfo } from '../views/Empty';
import { IC, PLAYS } from '../../shared/blocks.ts';
import { SIGK, SIGTXT, WHY, subOf, tier } from '../../shared/leads.ts';

export function signals(app: App) {
  const { s, set, go, chip, saved } = ctx(app);
  const AGE = ['20 minutes ago', '2 hours ago', 'Today', 'Yesterday', '2 days ago', '3 days ago'],
    SAY = {
      Hiring: 'I saw you are growing the sales team. Who handles the leads until they start?',
      'New branch': 'Congratulations on the new location. How are people finding it so far?',
      'Changed job': 'Congratulations on the new role. What is the first thing you want to fix?',
      'Visited our site': 'Thanks for stopping by. Was there something you could not find?',
      'Raised money': 'Congratulations on the round. Where will you grow first?',
      'Bad review': 'I read a recent review about slow replies. We can fix that part.',
    };
  const feed = app
      .everyone()
      .filter((r) => r.sig && !s.gone.includes(r.id))
      .map((r) => ({ r, n: app.score(r).n, age: r.age }))
      .sort((a, b) => b.n - a.n || a.age - b.age),
    pick = s.skind === 'All' ? feed : feed.filter((x) => x.r.sig === s.skind),
    txt = (r) =>
      r.ty === 'ppl' && r.sig === 'Hiring'
        ? 'works at ' + r.comp + ', which is hiring'
        : r.ty === 'ppl' && r.sig === 'Raised money'
          ? 'works at ' + r.comp + ', which just raised money'
          : SIGTXT[r.sig] + (r.sig === 'Changed job' ? ' at ' + r.comp : '');
  const act = (r) => {
      const sv = saved.has(r.id);
      return {
        sv: sv ? 'Saved' : 'Save',
        dis: sv,
        save: () => app.store([r], 'Ready to buy'),
        write: () => app.go('find', { type: r.ty, open: r.id, otab: 'write', draft: null }),
        pick: () => set({ focus: r.id }),
      };
    },
    co = (r) => r.comp || r.name,
    F = pick.find((x) => x.r.id === s.focus) || pick[0] || feed[0];
  const W = (nm) => s.watch.includes(nm);
  const waiting: EmptyInfo = {
    icon: IC.signals,
    title: s.leads.length ? 'Nothing new to act on yet' : 'Save some leads first',
    text: s.leads.length
      ? 'We look at the websites of your saved leads and watched companies every day. When one of them changes, they appear here with a line to open with.'
      : 'We watch the leads you save. When something changes for one of them, they appear here with a line to open with.',
    acts: s.leads.length
      ? [{ name: 'Find more leads', go: go('find') }]
      : [
          { name: 'Find leads', go: go('find') },
          { name: 'Import a list', go: go('enrich') },
        ],
  };
  return {
    quiet: !feed.length,
    waiting,
    kinds: SIGK.map((k) => ({ name: k, why: WHY[k] })),
    skinds: ['All', ...SIGK].map((k) => ({
      ...chip(k, s.skind === k, () => set({ skind: k, focus: null })),
      n: k === 'All' ? feed.length : feed.filter((x) => x.r.sig === k).length,
    })),
    fx: F
      ? {
          ...app.av(F.r.name),
          ...act(F.r),
          name: F.r.name,
          sub: subOf(F.r) + '. ' + AGE[F.age],
          n: F.n,
          text: txt(F.r).charAt(0).toUpperCase() + txt(F.r).slice(1),
          why: WHY[F.r.sig],
          say: SAY[F.r.sig],
          wt: W(co(F.r)) ? 'Watching ' + co(F.r) : 'Watch ' + co(F.r),
          watch: () => app.save({ watch: W(co(F.r)) ? s.watch.filter((n) => n !== co(F.r)) : [...s.watch, co(F.r)] }),
        }
      : ({} as any),
    feed: pick.slice(0, 9).map(({ r, n, age }) => {
      const t = tier(n);
      return {
        ...app.av(r.name),
        ...act(r),
        name: r.name,
        sub: subOf(r),
        text: txt(r),
        when: AGE[age],
        n,
        sbg: t[1],
        sink: t[2],
        skip: () => app.save({ gone: [...s.gone, r.id] }),
        skipA: 'Hide ' + r.name,
      };
    }),
    more: !pick.length
      ? 'Nobody with this signal right now.'
      : pick.length > 9
        ? 'and ' + (pick.length - 9) + ' more with a lower fit'
        : 'That is everyone.',
    watched: s.watch.map((nm) => {
      const h = feed.find((x) => co(x.r) === nm);
      return {
        ...app.av(nm),
        name: nm,
        text: h ? (h.r.comp ? h.r.name + ' ' : '') + txt(h.r) : 'Nothing new yet',
        aria: 'Stop watching ' + nm,
        cut: () => app.save({ watch: s.watch.filter((n) => n !== nm) }),
      };
    }),
    wname: s.wname,
    setWname: (e) => set({ wname: e.target.value }),
    addWatch: (e) => {
      e.preventDefault();
      const n = s.wname.trim();
      if (n && !W(n)) {
        app.save({ watch: [...s.watch, n] });
        set({ wname: '' });
      }
    },
    alerts: SIGK.map((k) => {
      const on = !!s.alerts[k];
      return {
        name: k,
        why: WHY[k],
        on,
        track: on ? '#1B1726' : '#8B94A5',
        side: on ? 'flex-end' : 'flex-start',
        aria: 'Alerts for ' + k,
        flip: () => app.save({ alerts: { ...s.alerts, [k]: !on } }),
      };
    }),
    sigAuto: () => app.buildNew(PLAYS[4].text),
  };
}
export type SignalsVM = ReturnType<typeof signals>;
