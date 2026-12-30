import type { App } from '../App';
import { ctx, icpPicks } from './ctx';
import type { EmptyInfo } from '../views/Empty';
import { IC, PLAYS, PRICE, graph, parse } from '../../shared/blocks.ts';
import { SECTORS, TYPES, has, num, plural, subOf, tier } from '../../shared/leads.ts';
import { ALLCITY, ALLKIND, PLACES } from '../../shared/places.ts';
import { ago } from '../format';
import type { Row } from '../../shared/leads.ts';

const NOUN: Record<string, string> = { ppl: 'person', cmp: 'company', biz: 'business', soc: 'profile', web: 'contact' };
/** "1 person", "214 businesses". */
const count = (n: number, type: string) =>
  num(n) +
  ' ' +
  (n === 1 ? NOUN[type] : { person: 'people', company: 'companies', business: 'businesses' }[NOUN[type]] || NOUN[type] + 's');
/** The design's filter choices, plus values that only appear in live leads. */
const withLive = (os: string[], k: string, all: Row[]) => {
  if (!['ind', 'city', 'plat'].includes(k)) return os;
  const n = new Map<string, number>();
  for (const r of all) if (r.source !== 'sample' && r[k] && !os.includes(r[k])) n.set(r[k], (n.get(r[k]) || 0) + 1);
  return n.size
    ? [
        ...os,
        ...[...n]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 12)
          .map((x) => x[0]),
      ]
    : os;
};
/** Filters that a live search understands. The others only narrow down what was found. */
const ASKED = ['ind', 'city', 'site', 'level', 'dept', 'size', 'plat'];
/** Words that stand for "we do not know". Shown as a dash, and a column of nothing else is left out. */
const BLANK = ['', 'Not known', 'No rating', 'None'];
const ABOUT: Record<string, string> = {
  biz: 'Local business search is switched off on this server.',
  ppl: 'Searching for people is not switched on yet.',
  cmp: 'Searching for companies is not switched on yet.',
  soc: 'Searching for social profiles is not switched on yet.',
};
/** Where a lead came from, in words. */
const foundOn = (r: Row) =>
  ({
    Overture: 'Overture Maps, a public business listing',
    OpenStreetMap: 'OpenStreetMap, a public business listing',
    Hunter: 'Company website, through Hunter',
    Google: 'Google business listing',
    Apollo: 'Apollo, a business directory',
    inbound: 'They wrote to you',
    form: 'Your website form',
    import: 'A list you imported',
    api: 'Your own system',
  })[r.source as string] ||
  (r.ty === 'ppl'
    ? 'Company website and public profile'
    : r.ty === 'cmp'
      ? 'Company website'
      : r.ty === 'biz'
        ? 'Public business listing'
        : r.ty === 'soc'
          ? 'Public ' + r.plat + ' profile'
          : r.site);
export function find(app: App) {
  const { s, set, go, chip, listNames, saved } = ctx(app);
  const real = !app.props.sample,
    T = TYPES[s.type as string],
    /** The search that is open. Nothing is listed before there is one. */
    found: Row | null = real ? s.found[s.type] || null : null,
    all: Row[] = real ? ((found?.ids || []).map((x: string) => app.row(x)).filter(Boolean) as Row[]) : app.data(s.type),
    f = s.f[s.type] || {},
    hide = s.hide[s.type] || [],
    get = (k) => f[k] || { in: [], out: [] };
  const fit = (r, skip?: string) =>
    Object.keys(f).every((k) => {
      if (k === skip) return true;
      const x = f[k];
      return (
        (!x.in.length ||
          x.in.some((o) => has(r, k, o)) ||
          // The search already asked for this, and nothing about this lead says otherwise.
          (!!found && ['', 'Not checked'].includes(r[k] ?? '') && !x.in.includes('No website') && !!found.f[k])) &&
        !x.out.some((o) => has(r, k, o))
      );
    });
  const base = all.filter((r) => fit(r)),
    tabs = { all: base, new: base.filter((r) => !saved.has(r.id)), saved: base.filter((r) => saved.has(r.id)) };
  let res = tabs[s.tab].map((r) => ({ ...r, _score: app.score(r).n }));
  const { k: sk, d } = s.sort;
  res.sort((a, b) => {
    const x = a['_' + sk] ?? a[sk] ?? '',
      y = b['_' + sk] ?? b[sk] ?? '';
    return (x > y ? 1 : x < y ? -1 : 0) * d;
  });
  const N = 15,
    pages = Math.max(1, Math.ceil(res.length / N)),
    pg = Math.min(s.page, pages - 1),
    rows = res.slice(pg * N, pg * N + N),
    sel = s.sel.filter((i) => all.some((r) => r.id === i)),
    setF = (nf) => set({ f: { ...s.f, [s.type]: nf }, page: 0 });
  const put = (k, side, o) => {
    const x = get(k),
      other = side === 'in' ? 'out' : 'in',
      on = x[side].includes(o),
      nx = { [side]: on ? x[side].filter((q) => q !== o) : [...x[side], o], [other]: x[other].filter((q) => q !== o) };
    const nf = { ...f, [k]: nx };
    if (!nx.in.length && !nx.out.length) delete nf[k];
    setF(nf);
  };
  const fq = s.fq.trim().toLowerCase(),
    known = (k: string) => !real || !rows.length || res.some((r) => !BLANK.includes(r[k] ?? '')),
    cols = T.cols.filter((c) => c[1] === 'name' || (!hide.includes(c[1]) && known(c[1]))),
    noted = rows.some((r) => s.notes[r.id]),
    op = s.open && app.row(s.open),
    sc = op ? app.score(op) : { n: 0, why: [] },
    ti = tier(sc.n),
    name = s.listName.trim() || 'New list',
    selRows = () => sel.map((i) => app.row(i)),
    flipP = (p) => () => set({ panel: s.panel === p ? '' : p });
  const head = ([n, k]: string[]) => ({
    name: n,
    dir: sk === k ? (d > 0 ? '↑' : '↓') : '',
    sort: () => set({ sort: { k, d: sk === k ? -d : k === 'score' ? -1 : 1 } }),
  });
  const busy = s.finding === s.type,
    can = app.canFind(s.type),
    filtered = Object.keys(f).length > 0,
    /** Other filters than the ones this search was made with. */
    changed = !!found && s.type !== 'web' && JSON.stringify(f) !== JSON.stringify(found.f),
    paid = s.type === 'ppl' && !!s.server.paidPeople,
    /** The words of the open search still count when only the filters changed. */
    words = () => (found && s.q === found.q ? { word: found.word, site: found.site } : { word: '', site: '' }),
    look = () => app.look(s.type, { f, ...words() }, { q: s.q }),
    submit = () => {
      const text = s.q.trim();
      if (!real) {
        const n = text && app.search(s.q);
        if (text)
          app.say(n ? 'Set ' + plural(n, 'filter') + ' from your description' : 'No filter matched, so everything is shown');
      } else if (text && text !== (found?.q || '').trim()) app.search(s.q);
      else if (filtered || found) void look();
      else app.say('Describe who you are looking for, or pick a filter first.');
    };
  /** What to say when the table has no rows, and what to do about it. */
  const nothing = (): EmptyInfo | null => {
    if (res.length || busy) return null;
    const clear = { name: 'Clear the filters', go: () => setF({}) };
    if (real && !can)
      return {
        icon: IC.find,
        title: ABOUT[s.type],
        text: s.user.admin
          ? 'You can switch it on by adding its key. The System page shows which one.'
          : app.canFind('biz')
            ? 'You can search local businesses, or bring your own list.'
            : 'You can bring your own list.',
        acts: [
          ...(s.user.admin ? [{ name: 'Open System', go: () => location.assign('/admin/system') }] : []),
          ...(app.canFind('biz') && s.type !== 'biz'
            ? [{ name: 'Search local businesses', go: () => set({ type: 'biz' }) }]
            : []),
          { name: 'Import a list', go: go('enrich') },
        ],
      };
    if (s.miss)
      return {
        icon: IC.find,
        title: 'We do not cover ' + s.miss + ' yet',
        text: `Search covers ${ALLCITY.length} cities in ${new Set(Object.values(PLACES).map((p) => p[2])).size} countries. Pick one of them under City.`,
      };
    if (s.lost)
      return { icon: IC.find, title: 'The search did not finish', text: s.lost, acts: [{ name: 'Try again', go: look }] };
    if (real && !found) return null;
    if (real && !all.length)
      return {
        icon: IC.find,
        title: 'Nothing found',
        text:
          s.type === 'web'
            ? 'No public email address or phone number is on those websites.'
            : 'There is nothing for “' + found!.name + '”. Try another city, a broader industry or fewer filters.',
      };
    if (s.tab === 'saved')
      return { icon: IC.find, title: 'None of these are saved yet', text: 'Tick the ones you like, then choose “Save to list”.' };
    if (s.tab === 'new' && base.length)
      return { icon: IC.find, title: 'You saved all of these', text: 'Load more, or search for something else.' };
    return {
      icon: IC.find,
      title: 'Nothing matches these filters',
      text: changed ? 'Search again to look for leads that do.' : 'Remove a filter to see more.',
      acts: [...(changed ? [{ name: 'Search again', go: look }] : []), ...(filtered ? [clear] : [])],
    };
  };
  const like = (r) => {
    const nf = {};
    (real ? ['ind', 'city', 'level', 'plat'] : ['ind', 'level', 'site', 'plat', 'growth']).forEach((k) => {
      if (r[k] && TYPES[r.ty].f.some((x) => x[1] === k)) nf[k] = { in: [r[k]], out: [] };
    });
    set({ type: r.ty, f: { ...s.f, [r.ty]: nf }, page: 0, open: null, tab: real ? 'all' : 'new', sel: [], q: '' });
    if (real) void app.look(r.ty, { f: nf, word: '', site: '' });
    else app.say('Showing new leads similar to ' + r.name);
  };
  return {
    q: s.q,
    setQ: (e) => set({ q: e.target.value }),
    askAi: (e) => {
      e.preventDefault();
      submit();
    },
    quick: real
      ? []
      : [
          'Restaurants in Lagos with no website',
          'Founders in fintech',
          'Fast growing companies hiring',
          'Beauty accounts on TikTok',
        ].map((n) => ({
          name: n,
          go: () => app.say('Set ' + plural(app.search(n), 'filter') + ' for you'),
        })),
    hint:
      {
        ppl: 'For example: marketing directors in fintech, Lagos',
        cmp: 'For example: logistics companies in Nairobi',
        soc: 'For example: beauty accounts on TikTok',
      }[s.type as string] || 'For example: hotels in Abuja with no website',
    /** What a search costs, before it is made. */
    cost: !real
      ? ''
      : paid
        ? 'Each new person costs 1 credit, with their work email. A search finds up to 20 people.'
        : s.type === 'web'
          ? 'Reading websites is free.'
          : 'Searching is free. An email address costs 1 credit and a phone number 8.',
    canSearch: can,
    busy,
    busyText: s.type === 'web' ? 'Reading those websites' : 'Searching',
    /** Nothing was searched yet: only the way to start, and what was searched before. */
    blank: real && can && !found && !busy && !s.miss && !s.lost,
    blankText:
      s.type === 'web'
        ? 'Paste web addresses above. We list the email addresses and phone numbers that are public on them.'
        : 'Describe who you want above, or pick filters and press Search. Your results appear here.',
    recent: (real ? (s.finds as Row[]) : []).map((x) => ({
      id: x.id,
      name: x.name,
      sub: [count(x.total, x.type), ago(x.at)].join(', '),
      go: () => void app.reopen(x.id),
    })),
    forget: () => {
      set({ finds: [] });
      void app.send('DELETE', '/finds', undefined, ['finds']);
    },
    has: !real || !!found,
    title: found?.name || '',
    from: found
      ? (found.total > all.length ? `${num(all.length)} of ${count(found.total, s.type)}` : count(all.length, s.type)) +
        ', from ' +
        found.from
      : '',
    credit:
      found?.from === 'Overture Maps'
        ? 'https://overturemaps.org'
        : found?.from === 'OpenStreetMap'
          ? 'https://www.openstreetmap.org/copyright'
          : '',
    changed,
    look,
    moreText:
      found &&
      s.type !== 'web' &&
      !changed &&
      !busy &&
      (found.total > all.length || (paid && all.length >= 20 && all.length % 20 === 0))
        ? paid
          ? 'Find 20 more'
          : 'Load ' + Math.min(100, found.total - all.length) + ' more'
        : '',
    loadMore: () => app.look(s.type, { f, word: found!.word, site: found!.site }, { q: found!.q, more: found!.id }),
    fCards: s.fv === 'cards',
    fTable: s.fv === 'table',
    cardText: s.fv === 'cards' ? 'Show as table' : 'Show as cards',
    flipCards: () => set({ fv: s.fv === 'cards' ? 'table' : 'cards' }),
    types: Object.keys(TYPES).map((k) => ({
      name: TYPES[k].name,
      on: k === s.type,
      w: k === s.type ? 600 : 500,
      ink: k === s.type ? '#1B1726' : '#414959',
      line: k === s.type ? '#1B1726' : 'transparent',
      pick: () =>
        set({
          type: k,
          page: 0,
          sel: [],
          open: null,
          sort: { k: 'score', d: -1 },
          tab: 'all',
          panel: '',
          q: s.found[k]?.q || '',
          miss: '',
          lost: '',
        }),
    })),
    filOpen: s.filO ? 'open' : '',
    flipFil: () => set({ filO: !s.filO }),
    fromFil: (panel: string) => () => set({ filO: false, panel }),
    showN: 'Show ' + plural(res.length, 'lead'),
    fq: s.fq,
    setFq: (e) => set({ fq: e.target.value }),
    isWeb: s.type === 'web',
    urls: s.urls,
    setUrls: (e) => set({ urls: e.target.value }),
    scan: async (e?) => {
      e?.preventDefault();
      if (!s.urls.trim()) return app.say('Paste at least one web address first.');
      set({ sel: [], page: 0, finding: 'web' });
      const r = await app.send('POST', '/scan', { urls: s.urls });
      if (r && real) await app.show1(r).catch((x) => app.fail(x));
      else if (r) {
        app.say(plural(r.n, 'contact') + ' found');
        app.refresh(['catalog']);
      }
      set({ finding: '' });
    },
    groups: T.f
      .map(([gn, k, os0]) => {
        const wide =
            real && (k === 'city' ? ALLCITY : k !== 'ind' ? [] : s.type === 'biz' ? ALLKIND : s.type === 'soc' ? [] : SECTORS),
          os = [...new Set([...withLive(os0, k, all), ...get(k).in, ...get(k).out, ...(fq && wide ? wide : [])])],
          x = get(k),
          n = x.in.length + x.out.length,
          shown = fq ? os.filter((o) => o.toLowerCase().includes(fq) || gn.toLowerCase().includes(fq)) : os,
          open = fq ? shown.length > 0 : !!s.fo[k] || n > 0;
        return {
          gn,
          k,
          hideMe:
            (!!fq && !shown.length) ||
            // Before a search only what can be searched for. Afterwards also what the results have an answer to.
            (real && !n && !(can && ASKED.includes(k)) && !os.some((o) => all.some((r) => has(r, k, o)))),
          more: wide && open && !fq ? wide.filter((o) => !os.includes(o)) : [],
          add: (o: string) => o && put(k, 'in', o),
          name: gn,
          badge: n || '',
          open,
          turn: open ? 'rotate(180deg)' : 'none',
          flip: () => set({ fo: { ...s.fo, [k]: !s.fo[k] } }),
          opts: open
            ? shown.map((o) => ({
                name: o,
                on: x.in.includes(o),
                not: x.out.includes(o),
                n: all.filter((r) => fit(r, k) && has(r, k, o)).length || (real ? '' : 0),
                canNot: all.length > 0,
                deco: x.out.includes(o) ? 'line-through' : 'none',
                nbg: x.out.includes(o) ? '#FFE1E1' : 'transparent',
                nink: x.out.includes(o) ? '#A12626' : '#5A6272',
                naria: 'Leave out ' + o,
                flip: () => put(k, 'in', o),
                no: () => put(k, 'out', o),
              }))
            : [],
        };
      })
      .filter((g) => !g.hideMe),
    chips: Object.keys(f).flatMap((k) => [
      ...f[k].in.map((o) => ({ name: o, bg: '#EDEAF6', ink: '#1B1726', aria: 'Remove filter ' + o, cut: () => put(k, 'in', o) })),
      ...f[k].out.map((o) => ({
        name: 'Not ' + o,
        bg: '#FFE1E1',
        ink: '#A12626',
        aria: 'Remove filter not ' + o,
        cut: () => put(k, 'out', o),
      })),
    ]),
    hasChips: Object.keys(f).length > 0,
    clearF: () => setF({}),
    rtabs: [
      ['all', 'Total'],
      ['new', 'New'],
      ['saved', 'Saved'],
    ].map(([k, n]) => ({
      name: n,
      n: num(tabs[k].length),
      on: s.tab === k,
      bg: s.tab === k ? '#FFFFFF' : 'transparent',
      w: s.tab === k ? 600 : 500,
      pick: () => set({ tab: k, page: 0, sel: [] }),
    })),
    noSel: !sel.length,
    anySel: sel.length > 0,
    selText: sel.length + ' picked',
    barBg: sel.length ? '#EDEAF6' : '#FFFFFF',
    unsel: () => set({ sel: [] }),
    pSaved: s.panel === 'saved',
    pCols: s.panel === 'cols',
    pIcp: s.panel === 'icp',
    pSave: s.panel === 'save' && sel.length > 0,
    tSaved: flipP('saved'),
    tCols: flipP('cols'),
    tIcp: flipP('icp'),
    tSave: flipP('save'),
    closeP: () => set({ panel: '' }),
    searches: s.searches.map((x, i) => ({
      name: x.name,
      type: TYPES[x.type].name,
      bell: x.alert ? 'Alerts on' : 'Alerts off',
      on: x.alert,
      load: () => {
        set({ type: x.type, f: { ...s.f, [x.type]: x.f }, page: 0, sel: [], tab: 'all', panel: '', q: x.word || x.site || '' });
        if (real) void app.look(x.type, { f: x.f, word: x.word, site: x.site }, { q: x.word || x.site || '' });
      },
      alert: () => {
        set({ searches: s.searches.map((y, j) => (j === i ? { ...y, alert: !y.alert } : y)) });
        void app.send('PATCH', '/searches/' + x.id, { alert: !x.alert }, ['searches']);
      },
    })),
    noSearches: !s.searches.length,
    sname: s.sname,
    setSname: (e) => set({ sname: e.target.value }),
    addSearch: (e) => {
      e.preventDefault();
      const n = s.sname.trim() || found?.name || TYPES[s.type].name + ' search';
      set({ sname: '' });
      void app
        .send('POST', '/searches', { name: n, type: s.type, f, ...words() })
        .then((r) => r && app.say('Saved. You will hear when new leads match.'));
    },
    colOpts: T.cols.slice(1).map(([n, k]) => ({
      name: n,
      on: !hide.includes(k),
      flip: () => set({ hide: { ...s.hide, [s.type]: hide.includes(k) ? hide.filter((x) => x !== k) : [...hide, k] } }),
    })),
    ...icpPicks(app),
    cEmail: plural(
      sel.filter((i) => {
        const r = app.row(i);
        return r && r.email && !(s.shown[i] || {}).email;
      }).length * PRICE.email,
      'credit',
    ),
    cPhone: plural(
      sel.filter((i) => {
        const r = app.row(i);
        return r && r.phone && !(s.shown[i] || {}).phone;
      }).length * PRICE.phone,
      'credit',
    ),
    cRes: plural(sel.filter((i) => !s.notes[i]).length * PRICE.research, 'credit'),
    bEmail: () => app.request('email', sel),
    bPhone: () => app.request('phone', sel),
    bRes: () => app.request('research', sel),
    csv: () => app.csv(sel),
    bAuto: async () => {
      const ids = sel,
        g = parse(PLAYS[0].text)!;
      g.nodes[0].v.list = name;
      if (!(await app.store(selRows(), name))) return;
      const id = app.create(g, 'Follow up: ' + name);
      await app.chain;
      void app.send('POST', '/leads/send', { ids, auto: id });
    },
    listName: s.listName,
    setListName: (e) => set({ listName: e.target.value }),
    pickLists: listNames.slice(0, 4).map((n) => ({ name: n, pick: () => set({ listName: n }) })),
    save: (e) => {
      if (e && e.preventDefault) e.preventDefault();
      app.store(selRows(), name);
    },
    saveText: 'Save ' + plural(sel.length, 'lead'),
    colsA: [cols[0], ['Fit', 'score']].map(head),
    sigCol: known('sig'),
    cols: [...cols.slice(1), ...(known('sig') ? [['Signal', 'sig']] : []), ...(noted ? [['AI note', 'note']] : [])].map(head),
    rows: rows.map((r) => {
      const on = sel.includes(r.id),
        sh = s.shown[r.id] || {},
        t = tier(r._score);
      const good = app
        .score(r)
        .why.filter((w) => w.ok)
        .slice(-2)
        .map((w) => w.text);
      return {
        ...app.av(r.name),
        sub: subOf(r),
        bar: r._score >= 75 ? '#2E9E6B' : r._score >= 55 ? '#C98A00' : '#B9B2C9',
        reason: good.length ? good.join('. ') + '.' : 'Few things match your ideal customer.',
        write: () => set({ open: r.id, otab: 'write', draft: null }),
        name: r.name,
        sid: r.id,
        saved: saved.has(r.id),
        score: r._score,
        sbg: t[1],
        sink: t[2],
        slabel: t[0] + ' fit',
        cells: cols.slice(1).map((c) => {
          const v = r[c[1]] || '',
            none = real && BLANK.includes(v);
          return { t: none ? '–' : v, none };
        }),
        sig: r.sig || '',
        hasSig: !!r.sig,
        noted,
        note: s.notes[r.id] || '',
        on,
        aria: 'Pick ' + r.name,
        bg: on ? '#F6F4FB' : r.id === s.open ? '#F4F5F8' : '#FFFFFF',
        email: sh.email || '',
        eShown: !!r.email && !!sh.email,
        eHid: !!r.email && !sh.email,
        eNone: !r.email,
        phone: sh.phone || '',
        pShown: !!r.phone && !!sh.phone,
        pHid: !!r.phone && !sh.phone,
        pNone: !r.phone,
        ea: 'Show email for ' + r.name + ', 1 credit',
        pa: 'Show phone for ' + r.name + ', 8 credits',
        flip: () => set({ sel: on ? sel.filter((x) => x !== r.id) : [...sel, r.id] }),
        open: () => set({ open: r.id, otab: 'about', draft: null }),
        getE: () => app.request('email', [r.id]),
        getP: () => app.request('phone', [r.id]),
      };
    }),
    pageAll: rows.length > 0 && rows.every((r) => sel.includes(r.id)),
    flipPage: () => {
      const ids = rows.map((r) => r.id),
        full = ids.every((i) => sel.includes(i));
      set({ sel: full ? sel.filter((i) => !ids.includes(i)) : [...new Set([...sel, ...ids])] });
    },
    empty: nothing(),
    pageText: res.length ? pg * N + 1 + ' to ' + Math.min(res.length, pg * N + N) + ' of ' + num(res.length) : '',
    noPrev: pg === 0,
    noNext: pg >= pages - 1,
    prev: () => set({ page: pg - 1 }),
    nxt: () => set({ page: pg + 1 }),
    hasOpen: !!op,
    closeLead: () => set({ open: null }),
    otabs: [
      ['about', 'About'],
      ['fit', 'Fit'],
      ['write', 'Write'],
    ].map(([k, n]) => ({
      name: n,
      on: s.otab === k,
      w: s.otab === k ? 600 : 500,
      line: s.otab === k ? '#1B1726' : 'transparent',
      pick: () => set({ otab: k }),
    })),
    oAbout: s.otab === 'about',
    oFit: s.otab === 'fit',
    oWrite: s.otab === 'write',
    tones: ['Friendly', 'Formal', 'Short'].map((t) => chip(t, s.tone === t, () => set({ tone: t, draft: null }))),
    chans: ['Email', 'WhatsApp', 'TikTok'].map((t) => chip(t, s.chan === t, () => set({ chan: t, draft: null }))),
    o: op
      ? {
          ...app.av(op.name),
          name: op.name,
          sub: subOf(op),
          score: sc.n,
          tier: ti[0] + ' fit',
          tbg: ti[1],
          tink: ti[2],
          why: sc.why.map((w) => ({ ...w, mark: w.ok ? '✓' : '–' })),
          facts: [
            ...T.cols
              .slice(1)
              .filter(([, key]) => !real || !BLANK.includes(op[key] ?? ''))
              .map(([k, key]) => ({ k, v: op[key] || 'Not known' })),
            ...(op.addr ? [{ k: 'Address', v: op.addr }] : []),
            ...(real && /^https?:/.test(op.url || '')
              ? [{ k: 'Web page', v: op.url.replace(/^https?:\/\/(www\.)?|\/$/g, ''), href: op.url }]
              : []),
            ...(op.sig ? [{ k: 'Signal', v: op.sig }] : []),
            { k: 'Found on', v: foundOn(op) },
            {
              k: 'Email',
              v: !op.email ? 'Not found' : (s.shown[op.id] || {}).email || 'Hidden, 1 credit',
              href: real && op.email && (s.shown[op.id] || {}).email ? 'mailto:' + s.shown[op.id].email : undefined,
            },
            {
              k: 'Phone',
              v: !op.phone ? 'Not found' : (s.shown[op.id] || {}).phone || 'Hidden, 8 credits',
              href:
                real && op.phone && (s.shown[op.id] || {}).phone
                  ? 'tel:' + s.shown[op.id].phone.replace(/[^+\d]/g, '')
                  : undefined,
            },
          ],
          canE: !real || (op.email && !(s.shown[op.id] || {}).email),
          canP: !real || (op.phone && !(s.shown[op.id] || {}).phone),
          ...(() => {
            const co = op.ty === 'ppl' ? op.comp : op.ty === 'cmp' ? op.name : null,
              m = co
                ? app
                    .data('ppl')
                    .filter((x) => x.comp === co && x.id !== op.id)
                    .slice(0, 3)
                : [];
            return {
              hasMates: m.length > 0,
              mateTitle: 'Others at ' + co,
              mates: m.map((x) => ({
                ...app.av(x.name),
                name: x.name,
                title: x.title,
                go: () => set({ type: 'ppl', open: x.id, otab: 'about', draft: null }),
              })),
            };
          })(),
          hasNote: !!s.notes[op.id],
          noNote: !s.notes[op.id],
          note: s.notes[op.id] || '',
          getE: () => app.request('email', [op.id]),
          getP: () => app.request('phone', [op.id]),
          research: () => app.request('research', [op.id]),
          save: () => app.store([op], name),
          like: () => like(op),
          saved: saved.has(op.id),
          unsaved: !saved.has(op.id),
          canLike: op.ty !== 'web',
          draft: s.draft ?? app.draftFor(op, s.tone, s.chan),
          setDraft: (e) => set({ draft: e.target.value }),
          limit:
            s.chan === 'Email'
              ? 'You can send this first.'
              : s.chan === 'WhatsApp'
                ? 'Send only after they opt in or write to you.'
                : 'Send only as a reply, within 48 hours of their message.',
          use: () => {
            const txt = s.draft ?? app.draftFor(op, s.tone, s.chan),
              k = { Email: 'email', WhatsApp: 'wa', TikTok: 'tt' }[s.chan];
            app.create(
              graph(
                [
                  [k === 'tt' ? 'tTik' : 'tList'],
                  [k, k === 'email' ? { sub: 'A quick idea for ' + op.name, msg: txt } : { msg: txt }],
                  ['wait'],
                  ['cond'],
                ],
                [['deal'], ['notify']],
                [['task']],
              ),
              'Message to ' + op.name,
            );
          },
        }
      : ({ facts: [], why: [] } as any),
  };
}
export type FindVM = ReturnType<typeof find>;
