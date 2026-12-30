import { SECTION } from '../../shared/sections.ts';
import type { App } from '../App';
import { ctx, links } from './ctx';
import { IC, PRICE } from '../../shared/blocks.ts';
import { num, plural } from '../../shared/leads.ts';

const none = {
  hasAsk: false,
  askTitle: '',
  askLines: [] as { k: string; v: string }[],
  askSkip: '',
  askOk: '',
  askYes: () => {},
  askNo: () => {},
};
/** The question asked before credits are spent. */
function asking(app: App) {
  const { s, set } = ctx(app);
  if (!s.ask) return none;
  const A = s.ask as { k: 'email' | 'phone' | 'research'; ids: string[]; skip: number },
    n = A.ids.length,
    c = n * PRICE[A.k],
    nm = {
      email: [
        'Show ' +
          plural(n, 'email address')
            .replace(/ss$/, 'sses')
            .replace(/addresss/, 'addresses'),
        'email',
      ],
      phone: ['Show ' + plural(n, 'phone number'), 'phone number'],
      research: ['Research ' + plural(n, 'lead') + ' with AI', 'lead'],
    }[A.k];
  return {
    hasAsk: true,
    askTitle: nm[0],
    askLines: [
      { k: 'Price', v: plural(PRICE[A.k], 'credit') + ' for each ' + nm[1] },
      { k: 'Total', v: plural(c, 'credit') },
      { k: 'You have', v: num(s.credits) },
      { k: 'Left after', v: num(Math.max(0, s.credits - c)) },
    ],
    askSkip: A.skip
      ? plural(A.skip, 'lead') + ' skipped: nothing found, or already paid for.'
      : 'You never pay twice for the same lead.',
    askOk: c <= s.credits ? 'Use ' + plural(c, 'credit') : 'Get more credits',
    askYes: () => (c <= s.credits ? app.pay(A.k, A.ids) : app.go('credits')),
    askNo: () => set({ ask: null }),
  };
}
export function shell(app: App) {
  const { s, set, go, waiting, dueN } = ctx(app),
    v = s.view,
    inApp = v !== 'signup' && v !== 'setup',
    at = (k: string) => v === k;
  /** The admin pages are a separate part of the site. */
  const open = (k: string) => (k === 'admin' ? () => location.assign('/admin') : go(k));
  const NAV: [string, string, [string, string, string, number?][]][] = [
    ['', SECTION.home, [['Home', 'home', 'Your day at a glance']]],
    [
      'Find',
      SECTION.find,
      [
        ['Search', 'find', 'Look up new people and businesses'],
        ['Ready to buy', 'signals', 'People with a reason to buy now'],
        ['Import a list', 'enrich', 'Bring your own names and fill in the gaps'],
      ],
    ],
    ['Keep', SECTION.keep, [['My leads', 'lists', 'Everyone you saved', s.leads.length]]],
    [
      'Reach out',
      SECTION.reach,
      [
        ['Automations', 'autos', 'Messages that send themselves', s.autos.filter((a) => a.on).length],
        ['Inbox', 'inbox', 'Replies from every channel', waiting],
        ['To do', 'tasks', 'Calls and approvals that need you', dueN],
      ],
    ],
    [
      'Close',
      SECTION.close,
      [
        ['Deals', 'deals', 'Track each sale until it is won', s.deals.filter((d) => !['Won', 'Lost'].includes(d.stage)).length],
        ['Reports', 'reports', 'What is working and what is not'],
      ],
    ],
    [
      'Account',
      SECTION.account,
      [
        ['Billing', 'credits', 'Your plan, credits and payments'],
        ['Settings', 'settings', 'Team, voice, connections and more'],
        ...(s.user.admin ? [['Admin', 'admin', 'Everyone who uses Leadyard'] as [string, string, string]] : []),
      ],
    ],
  ];
  const nav = NAV.map(([name, col, items]) => ({
    name,
    col,
    show: !!name && s.wide,
    line: !!name && !s.wide,
    items: items.map(([n, k, tip, c]) => {
      const on = v === k || (k === 'autos' && v === 'build');
      return {
        name: n,
        tip: n + ': ' + tip,
        icon: IC[k],
        cls: on ? 'n1' : 'n0',
        count: s.wide && c ? c : '',
        dot: !s.wide && !!c && ['inbox', 'tasks'].includes(k),
        cur: on ? ('page' as const) : undefined,
        bg: on ? col : 'transparent',
        ink: on ? '#1B1726' : '#DDD8E8',
        w: on ? 600 : 500,
        go: open(k),
      };
    }),
  }));
  // On a phone the four places people go most are always in reach, and the rest are one tap away.
  const MAIN = ['home', 'find', 'lists', 'inbox'],
    flat = NAV.flatMap(([, col, items]) =>
      items.map(([n, k, , c]) => ({
        k,
        name: n,
        icon: IC[k],
        col,
        n: c || 0,
        cur: v === k || (k === 'autos' && v === 'build') ? ('page' as const) : undefined,
        go: open(k),
      })),
    ),
    more = !!s.more;
  const mine = s.cfg.name.trim() || 'You';
  const gq = s.gq.trim().toLowerCase();

  return {
    /** The colour of the section that is open. */
    sec: flat.find((x) => x.cur)?.col || SECTION.home,
    tabs: MAIN.map((k) => flat.find((x) => x.k === k)!).map((x) => ({ ...x, n: x.k === 'inbox' ? x.n : 0 })),
    rest: flat.filter((x) => !MAIN.includes(x.k)),
    more,
    moreN: dueN,
    flipMore: () => set({ more: !more }),
    isSignup: at('signup'),
    isSetup: at('setup'),
    isApp: inApp,
    hasToast: !!s.toast,
    toast: s.toast as string,
    nav,
    ...asking(app),
    v_home: at('home'),
    v_find: at('find'),
    v_lists: at('lists'),
    v_signals: at('signals'),
    v_enrich: at('enrich'),
    v_inbox: at('inbox'),
    v_tasks: at('tasks'),
    v_autos: at('autos'),
    v_build: at('build'),
    v_deals: at('deals'),
    v_reports: at('reports'),
    v_credits: at('credits'),
    v_settings: at('settings'),
    ...{
      wide: s.wide,
      sideW: s.wide ? (app.props.sample ? '212px' : '240px') : '60px',
      sideJ: s.wide ? 'flex-start' : 'center',
      flipSide: () => set({ wide: !s.wide }),
      sideLabel: s.wide ? 'Hide the menu names' : 'Show the menu names',
      sideIcon: s.wide ? 'M4 4h16v16H4zM9 4v16M16 9l-3 3 3 3' : 'M4 4h16v16H4zM9 4v16M13 9l3 3-3 3',
      low: s.credits < s.maxC * 0.1,
    },
    ...{
      me: app.av(mine).ini,
      goSettings: go('settings'),
    },
    ...{
      gq: s.gq,
      setGq: (e) => set({ gq: e.target.value }),
      gOpen: gq.length > 1,
      gForm: (e) => {
        e.preventDefault();
        if (gq) (e.currentTarget.querySelector('.gfirst') as HTMLButtonElement | null)?.click();
      },
      ...links(app),
      gRes:
        gq.length > 1
          ? [
              ...NAV.flatMap((g) => g[2])
                .filter((n) => (n[0] + n[2]).toLowerCase().includes(gq))
                .map((n) => ({ name: n[0], kind: n[2], go: open(n[1]) })),
              ...s.leads
                .filter((l) => l.name.toLowerCase().includes(gq))
                .slice(0, 5)
                .map((l) => ({ name: l.name, kind: l.list, go: () => app.go('lists', { cur: 'All leads', lq: l.name }) })),
              ...s.autos
                .filter((a) => a.name.toLowerCase().includes(gq))
                .slice(0, 3)
                .map((a) => ({ name: a.name, kind: 'Automation', go: () => app.openAuto(a.id) })),
              { name: 'Search for “' + s.gq.trim() + '”', kind: 'New leads', go: () => app.search(s.gq) },
            ]
          : [],
    },
  };
}
export type ShellVM = ReturnType<typeof shell>;
