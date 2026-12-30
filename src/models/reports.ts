import type { App } from '../App';
import { day } from '../format';
import type { EmptyInfo } from '../views/Empty';
import { chip, ctx } from './ctx';
import { IC } from '../../shared/blocks.ts';
import { num } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
  SLOTS = ['08', '10', '12', '14', '16', '18'];
const shade = (x: number) =>
  ['#FFF3EC', '#FFDCCB', '#FFBC9F', '#FB8F66', '#DD4F27', '#9E3110'][x >= 15 ? 5 : Math.min(3, Math.floor(x / 3))];
/** Sentences worth acting on. Each one only appears when the numbers really show it. */
function learn(app: App, ch: Row[]) {
  const s = app.state,
    H: number[][] = s.stats.heat,
    out: { t: string; b: string; go: () => void }[] = [],
    first = s.autos[0]?.id as string | undefined,
    rate = (n: string) => {
      const c = ch.find((x) => x.ch === n);
      return c && c.sent >= 20 ? c.replies / c.sent : null;
    };
  const best = H.flatMap((r, d) => r.map((n, i) => ({ n, d, i }))).sort((a, b) => b.n - a.n)[0],
    wa = rate('WhatsApp'),
    em = rate('Email');
  if (best?.n >= 3 && first)
    out.push({
      t: `${DAYS[best.d]} at ${SLOTS[best.i]}:00 gets the most replies`,
      b: 'Send in that window',
      go: () => app.openAuto(first, { bt: 's' }),
    });
  if (wa !== null && em !== null && wa > em * 1.5 && first)
    out.push({
      t: 'WhatsApp gets far more replies than email',
      b: 'Ask for WhatsApp sooner',
      go: () => {
        app.openAuto(first, { side: 'ai' });
        setTimeout(() => void app.chatSend('Change the wait to 1 day'), 0);
      },
    });
  if (s.stats.sigRate > s.stats.coldRate)
    out.push({ t: 'Leads with a signal reply more often', b: 'See who is ready', go: () => app.go('signals') });
  return out;
}
export function reports(app: App) {
  const { s, set, go } = ctx(app),
    W: Row[] = s.stats.weeks,
    v: number[] = W.map((w) => w[s.met]),
    mx = Math.max(1, ...v),
    wk = W.map((w) => day(w.from)),
    all: Row[] = s.stats.per[s.per],
    ch = all.filter((c) => c.ch !== 'Instagram' || c.sent || c.replies),
    T = (k: string) => all.reduce((n, c) => n + c[k], 0),
    pct = (a: number, b: number) => Math.round((100 * a) / Math.max(1, b)) + '%';
  const quiet = !(s.stats.per[90] as Row[]).some((c) => c.sent || c.replies || c.meetings),
    start: EmptyInfo = {
      icon: IC.reports,
      title: 'Your numbers start with the first message',
      text: 'Once you write to people, this page shows what gets answers and what to change.',
      steps: [
        'Which channel gets the most replies, and what each meeting costs you.',
        'The days and hours when people answer.',
        'Suggestions you can apply with one click.',
      ],
      acts: s.leads.length
        ? [
            { name: 'Write to your leads', go: go('lists') },
            { name: 'Build an automation', go: go('autos') },
          ]
        : [{ name: 'Find your first leads', go: go('find') }],
    };
  return {
    quiet,
    start,
    pers: (
      [
        [7, '7 days'],
        [30, '30 days'],
        [90, '90 days'],
      ] as [number, string][]
    ).map(([k, n]) => chip(n, s.per === k, () => set({ per: k }))),
    kp: [
      ['Messages sent', num(T('sent'))],
      ['Replies', num(T('replies'))],
      ['Reply rate', pct(T('replies'), T('sent'))],
      ['Meetings', num(T('meetings'))],
      ['Credits for each meeting', T('meetings') ? num(Math.round(T('credits') / T('meetings'))) : '–'],
    ].map(([k, n]) => ({ k, n })),
    mets: [
      ['sent', 'Sent'],
      ['replies', 'Replies'],
      ['meetings', 'Meetings'],
    ].map(([k, n]) => chip(n, s.met === k, () => set({ met: k, hot: -1 }))),
    readout: s.hot >= 0 ? 'Week of ' + wk[s.hot] + ': ' + v[s.hot] : 'Last 8 weeks',
    bars: v.map((x, i) => ({
      h: Math.round((150 * x) / mx) + 'px',
      c: s.hot === i ? '#1B1726' : '#DD4F27',
      wk: wk[i],
      label: 'Week of ' + wk[i] + ', ' + x,
      show: () => set({ hot: i }),
      off: () => set({ hot: -1 }),
    })),
    chs: ch.map((c) => ({
      n: c.ch as string,
      a: num(c.sent),
      b: num(c.replies),
      r: pct(c.replies, c.sent),
      w: pct(Math.min(c.replies, c.sent), c.sent),
      c: c.meetings as number,
      d: num(c.credits),
    })),
    slots: SLOTS,
    heat: DAYS.map((d, i) => ({
      d: d.slice(0, 3),
      cells: ((s.stats.heat[i] || []) as number[]).map((x) => ({ x, bg: shade(x), ink: x >= 15 ? '#FFFFFF' : '#161A22' })),
    })),
    learn: learn(app, all),
  };
}
export type ReportsVM = ReturnType<typeof reports>;
