import { SECTION } from '../../shared/sections.ts';
import type { App } from '../App';
import { ctx, links } from './ctx';
import { autoRows } from './automations';
import { IC } from '../../shared/blocks.ts';
import { ST, has, naira, num, plural } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';
import { ago } from '../format';

export function home(app: App) {
  const { s, go, saved, waiting, dueN } = ctx(app);
  const rows = autoRows(app),
    st = (x) => s.leads.filter((l) => l.status === x).length,
    idle = s.leads.filter((l) => !l.auto).length,
    bad = rows.find((r) => r.state.startsWith('Needs') && r.on),
    savedIds = new Set(s.leads.map((l) => l.id)),
    strong = app.everyone('ppl', 'cmp', 'biz').filter((r) => r.sig && !savedIds.has(r.id) && app.score(r).n >= 80).length,
    stale = s.deals.find((d) => d.days > 7 && !['Won', 'Lost'].includes(d.stage));
  const month = s.stats.month,
    anyC = Object.values(s.conn).some(Boolean),
    todo = [
      ['Save your first leads', s.leads.length > 0, 'Find leads', go('find')],
      ['Connect an app to send from', anyC, 'Connect', go('conn')],
      ['Build an automation', s.autos.length > 0, 'Build', () => app.create(null, 'New automation')],
      ['Turn it on', s.autos.some((a) => a.on), 'Open', go('autos')],
    ];
  const rec = [
    waiting && [
      IC.inbox,
      plural(waiting, 'reply').replace(/replys/, 'replies') + ' waiting for you',
      'AI has written an answer for each one',
      'Open inbox',
      go('inbox'),
    ],
    dueN && [IC.tasks, plural(dueN, 'task') + ' due today', 'Calls and approvals, one at a time', 'Start', go('tasks')],
    strong &&
      s.leads.length && [
        IC.signals,
        plural(strong, 'strong lead') + ' ready to buy',
        'They fit your ideal customer, and something just changed for them',
        'See who',
        go('signals'),
      ],
    idle && [
      IC.autos,
      plural(idle, 'saved lead') + ' not in an automation',
      'Nobody is following up with them',
      'Choose',
      go('lists', { cur: 'All leads', stf: 'New' }),
    ],
    bad && [IC.bell, '“' + bad.name + '” needs a fix', 'Leads are stuck until it is sorted', 'Fix it', bad.open],
    stale && [
      IC.deals,
      stale.name + ' deal has gone quiet',
      'No activity for ' + stale.days + ' days, worth ' + naira(stale.val),
      'Open deals',
      go('deals'),
    ],
  ].filter(Boolean);
  return {
    ...links(app),
    hasTodo: todo.some((t) => !t[1]),
    todo: todo.map(([name, d, btn, g]) => ({
      name,
      btn,
      go: g,
      mark: d ? '✓' : '',
      ring: d ? '#08683E' : '#8B94A5',
      fill: d ? '#08683E' : '#FFFFFF',
    })),
    rec: rec.map(([icon, name, text, btn, g]) => ({ icon, name, text, btn, go: g })),
    hasRec: rec.length > 0,
    hAutos: rows.slice(0, 4),
    noAutos: !rows.length,
    hAny: s.leads.length > 0,
    hLine:
      waiting || dueN
        ? [
            waiting && (waiting === 1 ? '1 person is' : waiting + ' people are') + ' waiting for an answer',
            dueN && plural(dueN, 'task') + (dueN === 1 ? ' needs' : ' need') + ' you',
          ]
            .filter(Boolean)
            .join(', and ') + '.'
        : s.leads.length
          ? 'Nothing is waiting for you.'
          : 'Set up your workspace to start reaching customers.',
    flow: [
      ['Saved leads', s.leads.length ? plural(st('New'), 'new one') : 'None yet', s.leads.length, 'lists', SECTION.keep],
      [
        'In automations',
        plural(s.autos.filter((a) => a.on).length, 'automation') + ' on',
        s.autos.reduce((n, a) => n + a.prog, 0),
        'autos',
        SECTION.reach,
      ],
      ['Unread replies', waiting ? 'Waiting for an answer' : 'Nothing waiting', waiting, 'inbox', SECTION.reach],
      [
        'Open deals',
        'Not won or lost yet',
        s.deals.filter((d) => !['Won', 'Lost'].includes(d.stage)).length,
        'deals',
        SECTION.close,
      ],
    ].map(([name, text, n, k, bg]) => ({ name, text, n, bg, go: go(k) })),
    goal: s.mgoal,
    goalN: month,
    goalAria: month + ' of ' + s.mgoal + ' meetings',
    goalText: !month
      ? s.leads.length
        ? 'None booked yet.'
        : 'Meetings that people book with you count here.'
      : s.mgoal <= month
        ? 'You reached your goal.'
        : s.mgoal - month + ' more to reach your goal.',
    goalW: Math.min(100, Math.round((100 * month) / s.mgoal)) + '%',
    goalUp: () => app.save({ mgoal: s.mgoal + 5 }),
    goalDn: () => app.save({ mgoal: Math.max(5, s.mgoal - 5) }),
    hUsed: num(s.usedBy.reduce((n: number, l: Row) => n + l.n, 0)),
    hDays: s.usedBy.length ? 'used this month' : 'used so far',
    hPipe: Object.keys(ST).map((k) => ({
      name: k,
      n: st(k),
      bg: ST[k][0],
      ink: ST[k][1],
      go: go('lists', { cur: 'All leads', stf: k, lsel: [] }),
    })),
    hAct: [...s.leads]
      .sort((a, b) => b.at - a.at)
      .slice(0, 6)
      .map((l) => ({
        ...app.av(l.name),
        name: l.name,
        auto: l.auto || 'You',
        last: ago(l.at),
        what: {
          New: 'Saved to ' + l.list,
          Contacted: 'First message sent',
          Replied: 'Replied',
          Meeting: 'Meeting booked',
          Customer: 'Became a customer',
          'Not interested': 'Said no, messages stopped',
        }[l.status],
      })),
  };
}
export type HomeVM = ReturnType<typeof home>;
