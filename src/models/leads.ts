import type { App } from '../App';
import { ago, day } from '../format';
import type { EmptyInfo } from '../views/Empty';
import { ctx, links } from './ctx';
import { IC } from '../../shared/blocks.ts';
import { AV, ST, plural, tier } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';

export function leads(app: App) {
  const { s, set, go, listNames, waiting } = ctx(app);
  const all = s.leads.map((l) => {
    const r = app.row(l.id);
    return { ...l, n: r ? app.score(r).n : 0 };
  });
  const SM: [string, string, string, (l: Row) => boolean][] = [
    ['Answered you', 'They replied and are waiting for a person', '#7FDDB0', (l) => ['Replied', 'Meeting'].includes(l.status)],
    ['Best ones to write to', 'Strong fit, and nobody has written yet', '#FFC83D', (l) => l.n >= 75 && l.status === 'New'],
    [
      'Gone quiet',
      'You wrote more than two days ago',
      '#FF9B7A',
      (l) => l.status === 'Contacted' && l.at < Date.now() - 2 * 864e5,
    ],
    [
      'Nobody is following up',
      'Not in any automation',
      '#A9D4FF',
      (l) => !l.auto && !['Customer', 'Not interested'].includes(l.status),
    ],
  ];
  const sm = SM.find((x) => x[0] === s.cur),
    cur = sm || listNames.includes(s.cur) ? s.cur : 'All leads',
    inCur = (l) => (sm ? sm[3](l) : cur === 'All leads' || l.list === cur),
    lq = s.lq.trim().toLowerCase(),
    L = all
      .filter((l) => inCur(l) && (!lq || (l.name + l.sub).toLowerCase().includes(lq)) && (!s.stf || l.status === s.stf))
      .sort((a, b) => b.n - a.n),
    ls = s.lsel.filter((i) => L.some((l) => l.id === i));
  const NX = {
      New: 'Send the first message',
      Contacted: 'Wait, or follow up',
      Replied: 'Answer them',
      Meeting: 'Prepare for the call',
      Customer: 'Ask for a referral',
      'Not interested': 'Leave them alone',
    },
    item = (name, n, dot) => ({
      name,
      n,
      dot,
      on: name === cur,
      w: name === cur ? 600 : 500,
      bg: name === cur ? '#E9E2FF' : 'transparent',
      go: () => set({ cur: name, lsel: [], stf: '' }),
    });
  const x = all.find((l) => l.id === s.lo),
    st = x && x.status,
    ld = x
      ? {
          ...app.av(x.name),
          name: x.name,
          sub: x.sub,
          close: () => set({ lo: null }),
          note: s.lnotes[x.id] ?? x.note,
          setNote: (e) => app.note(x.id, e.target.value),
          full: () => app.go('find', { type: x.ty, open: x.id, otab: 'about', draft: null }),
          tip: {
            New:
              'Nobody has written yet. Fit is ' +
              x.n +
              ', so ' +
              (x.n >= 75 ? 'this one is worth writing to today.' : 'research them before you spend time.'),
            Contacted: 'No answer so far. A short second message usually helps.',
            Replied: 'They answered. Reply while it is fresh.',
            Meeting: 'You are talking soon. Track it as a deal.',
            Customer: 'They bought. Look for others like them.',
            'Not interested': 'They said no. Look for someone similar instead.',
          }[st],
          btn: {
            New: 'Write a message',
            Contacted: 'Write a follow-up',
            Replied: 'Open inbox',
            Meeting: 'Open deals',
            Customer: 'Find similar',
            'Not interested': 'Find similar',
          }[st],
          act: () => {
            if (st === 'Replied') app.go('inbox');
            else if (st === 'Meeting') app.go('deals');
            else
              app.go('find', {
                type: x.ty,
                open: x.id,
                otab: st === 'New' || st === 'Contacted' ? 'write' : 'about',
                draft: null,
              });
          },
          line: [...x.line].reverse().map((e: Row) => ({ t: e.t, d: day(e.at), c: e.c })),
        }
      : ({ line: [] } as any);
  return {
    ...links(app),
    lists: ['All leads', ...listNames].map((n, i) =>
      item(n, n === 'All leads' ? all.length : all.filter((l) => l.list === n).length, i ? AV[i % 6] : '#1B1726'),
    ),
    smart: SM.map((m) => item(m[0], all.filter(m[3]).length, m[2])),
    lWhy: ls.length ? '' : sm ? sm[1] : '',
    lq: s.lq,
    setLq: (e) => set({ lq: e.target.value }),
    stf: s.stf,
    setStf: (e) => set({ stf: e.target.value }),
    lTable: s.lv === 'table',
    lBoard: s.lv === 'board',
    boardText: s.lv === 'board' ? 'Show as table' : 'Show as board',
    flipBoard: () => set({ lv: s.lv === 'board' ? 'table' : 'board' }),
    hasLead: !!x,
    noLead: !x,
    ld,
    board: Object.keys(ST).map((k) => {
      const it = L.filter((l) => l.status === k);
      return {
        name: k,
        n: it.length,
        bg: {
          New: '#E7E3F0',
          Contacted: '#DCE9FF',
          Replied: '#FFE7A6',
          Meeting: '#CDF1DF',
          Customer: '#7FDDB0',
          'Not interested': '#ECEAF0',
        }[k],
        ink: '#1B1726',
        over: (e) => e.preventDefault(),
        drop: (e) => {
          e.preventDefault();
          if (s.drag2) {
            app.leadsNow([s.drag2], { status: k });
            set({ drag2: null });
          }
        },
        items: it.map((l) => ({
          ...app.av(l.name),
          name: l.name,
          n: l.n,
          drag: () => set({ drag2: l.id }),
          open: () => set({ lo: l.id }),
        })),
      };
    }),
    lCount: ls.length ? ls.length + ' picked' : plural(L.length, 'lead'),
    lAny: ls.length > 0,
    lNone: !ls.length,
    lBar: ls.length ? '#FFEFBF' : '#FFFFFF',
    lEmpty: (L.length
      ? null
      : !s.leads.length
        ? {
            icon: IC.lists,
            title: 'Nobody saved yet',
            text: 'Search for people and businesses, and save the ones you like. They stay here with everything that happens to them.',
            acts: [
              { name: 'Find leads', go: go('find') },
              { name: 'Import a list', go: go('enrich') },
            ],
          }
        : {
            icon: IC.lists,
            title: 'Nobody here right now',
            text:
              lq || s.stf
                ? 'No saved lead matches that search.'
                : sm
                  ? sm[1] + '. Leads come and go here by themselves.'
                  : 'Pick another list, or save more leads.',
            acts: [
              lq || s.stf
                ? { name: 'Show everyone', go: () => set({ lq: '', stf: '' }) }
                : { name: 'See all leads', go: () => set({ cur: 'All leads', lq: '', stf: '' }) },
            ],
          }) as EmptyInfo | null,
    lNew: !s.leads.length,
    lAutos: s.autos.slice(0, 4).map((a) => ({
      name: a.name,
      add: () => {
        void app.sendTo(a, ls);
        set({ lsel: [] });
      },
    })),
    lRemove: () => {
      set({ leads: s.leads.filter((l) => !ls.includes(l.id)), lsel: [] });
      void app.send('DELETE', '/leads', { ids: ls }, ['leads']).then((r) => r && app.say('Removed ' + plural(ls.length, 'lead')));
    },
    lAll: L.length > 0 && L.every((l) => ls.includes(l.id)),
    lFlipAll: () => set({ lsel: ls.length === L.length ? [] : L.map((l) => l.id) }),
    lRows: L.map((l) => {
      const on = ls.includes(l.id),
        t = tier(l.n),
        c = ST[l.status] || ST.New;
      return {
        ...l,
        last: ago(l.at),
        ...app.av(l.name),
        next: NX[l.status],
        auto: l.auto || 'None',
        on,
        sbg: t[1],
        sink: t[2],
        aria: 'Pick ' + l.name,
        saria: 'Status of ' + l.name,
        bg: on ? '#FFFAEB' : l.id === s.lo ? '#F5F0FF' : '#FFFFFF',
        tint: c[0],
        ink: c[1],
        open: () => set({ lo: l.id }),
        flip: () => set({ lsel: on ? ls.filter((i) => i !== l.id) : [...ls, l.id] }),
        setStatus: (e) => app.leadsNow([l.id], { status: e.target.value }),
      };
    }),
  };
}
export type LeadsVM = ReturnType<typeof leads>;
