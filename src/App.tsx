// Holds everything the screens show and every action they can take.
// Screens are split in two: src/models turns state into plain values, src/views draws them.
import React from 'react';
import { ApiError, api, saveFile } from './api';
import { av, setZone } from './format';
import { Dialog } from './Dialog';
import type { DialogProps } from './Dialog';
import { keepCur, payCur } from './currency';
import { PLANS, money, planCredits } from '../shared/plans.ts';
import type { Cur, PlanId } from '../shared/plans.ts';
import { clean, placeOf, titleOf } from '../shared/pages.ts';
import type { Sample } from './site/sample';
import { K, PRICE, command, costs, insertAfter, issuesOf, mk, nameFrom, parse, portsOf, removeNodes } from '../shared/blocks.ts';
import type { Graph } from '../shared/blocks.ts';
import { APPS, draftFor, num, plural, readSearch, scoreOf, subOf } from '../shared/leads.ts';
import type { Asked, Row } from '../shared/leads.ts';
import { shell } from './models/shell';
import { Shell } from './views/Shell';
import { screens } from './screens';

export type State = Record<string, any>;
export type Auto = Graph & {
  id: string;
  name: string;
  on: boolean;
  prog: number;
  done: number;
  rep: number;
  used: number;
  rules: Row;
  hits: Record<string, number>;
};
/** Pages for people who are not signed in yet. */
const ENTRY: Record<string, string> = { '/signup': 'signup', '/login': 'login', '/reset': 'forgot', '/verify': 'verify' };
const EMPTY = { ppl: [], cmp: [], biz: [], soc: [], web: [] };

/** The kind of lead that Search opens on: one we have, or can look for. */
const firstType = (r: Row): string => {
  const L = ['ppl', 'biz', 'cmp', 'soc'];
  return L.find((t) => r.server.sources[t]) || L.find((t) => r.catalog[t].length) || 'biz';
};
const initial = (): State => ({
  view: 'load',
  auth: 'signup',
  email: '',
  pass: '',
  code: '',
  token: '',
  asked: '',
  note: '',
  sent: null,
  sentAgain: false,
  busy: false,
  inviteBiz: '',
  wide: true,
  step: 1,
  toast: '',
  ask: null,
  gq: '',
  more: false,
  /** The kind of lead being looked up right now. */
  finding: '',
  /** What the last search of each kind found. Empty until someone searches. */
  found: {},
  /** Earlier searches, which open again for free. */
  finds: [],
  /** Why the last search has nothing to show: a place we do not cover, or no answer. */
  miss: '',
  lost: '',
  /** The currency that prices are shown in. */
  payIn: 'NGN',
  dialog: null,
  user: { role: 'Viewer' },
  server: { sources: {}, packs: [] },
  catalog: EMPTY,
  goal: 0,
  sell: '',
  ideal: '',
  example: '',
  onboarded: true,
  conn: {},
  connInfo: {},
  credits: 0,
  plan: { id: 'free', next: null, on: '' },
  maxC: 1,
  hasCard: false,
  cardCur: '',
  bills: [],
  log: [],
  usedBy: [],
  topup: false,
  cap: '500',
  icp: { ind: [], city: [], level: [] },
  q: '',
  type: 'ppl',
  f: {},
  fo: { level: 1, ind: 1, site: 1, plat: 1, role: 1, sig: 1, range: 1, booking: 1, dept: 1 },
  fq: '',
  tab: 'all',
  sort: { k: 'score', d: -1 },
  page: 0,
  sel: [],
  shown: {},
  notes: {},
  hide: {},
  panel: '',
  open: null,
  otab: 'about',
  tone: 'Friendly',
  chan: 'Email',
  draft: null,
  listName: 'New list',
  sname: '',
  filO: false,
  /** Phones only: the sheet that is open over an automation ("block" or "add"), and the path a new step goes on. */
  bs: '',
  bp: 0,
  searches: [],
  urls: '',
  leads: [],
  cur: 'All leads',
  lsel: [],
  lq: '',
  stf: '',
  skind: 'All',
  alerts: {},
  gone: [],
  raw: '',
  ename: '',
  erows: [],
  est: 0,
  convs: [],
  cid: null,
  cf: 'All',
  reply: {},
  tasks: [],
  tid: null,
  tf: 'Today',
  ttext: {},
  deals: [],
  drag2: null,
  mgoal: 10,
  focus: null,
  watch: [],
  wname: '',
  lv: 'table',
  lo: null,
  lnotes: {},
  fv: 'table',
  sec: 'profile',
  inv: '',
  cfg: {
    name: '',
    email: '',
    biz: '',
    cur: '',
    tz: '',
    sign: '',
    ban: '',
    day: 80,
    warm: true,
    track: true,
    unsub: '',
    never: '',
    hook: '',
    two: false,
    idle: '1 week',
    keep: 'Never',
  },
  team: [],
  mx: {},
  keys: [],
  imports: [],
  evs: [],
  per: 30,
  met: 'replies',
  hot: -1,
  stats: { month: 0, per: { 7: [], 30: [], 90: [] }, weeks: [], heat: [], sigRate: 0, coldRate: 0 },
  autos: [],
  aid: null,
  atab: 'mine',
  cat: 'All',
  nid: null,
  bt: 'b',
  side: 'block',
  prompt: '',
  chat: [],
  drag: null,
  test: null,
  zoom: 1,
  hist: [],
  kq: '',
  runs: {},
});

/** Where a visitor lands when the landing page shows one screen of the app. */
const SHOW: Record<string, (s: State) => State> = {
  find: () => ({ f: {} }),
  lists: (s) => ({ lo: s.leads[0]?.id, wide: false }),
  build: (s) => ({ aid: s.autos[0]?.id, nid: s.autos[0]?.nodes[3]?.id, zoom: 0.8, wide: false }),
};
export interface AppProps {
  /** Runs the app on sample leads in this browser tab, with no server and without touching the address bar. */
  sample?: Sample;
  start?: string;
}
export class App extends React.Component<AppProps, State> {
  state: State = initial();
  api: typeof api = (this.props.sample?.api as typeof api) || api;
  timers: ReturnType<typeof setTimeout>[] = [];
  tt?: ReturnType<typeof setTimeout>;
  moved = false;
  events?: EventSource;
  /** Edits that have not reached the server yet. Updates from the server never overwrite these. */
  later = new Map<string, { t: ReturnType<typeof setTimeout>; run: () => Promise<unknown> }>();
  saving: Row = {};
  /** Settings on their way to the server, oldest first. */
  sent: Row[] = [];
  /** Counts saves as they start and end, to spot an answer that may be older than what was saved. */
  saves = 0;
  chain: Promise<unknown> = Promise.resolve();
  /** Counts searches, so a slow answer never replaces a newer one. */
  looks = 0;
  want = new Set<string>();
  wantT?: ReturnType<typeof setTimeout>;
  tyof = new Map<string, string>();
  rowsById = new Map<string, Row>();

  // ---- Start, sign in, stay up to date ----
  componentDidMount() {
    const { sample } = this.props;
    addEventListener('keydown', this.keys);
    if (sample) {
      sample.changed = () => this.refresh(['settings']);
      void this.boot();
      return;
    }
    addEventListener('popstate', this.back);
    addEventListener('beforeunload', this.flushAll);
    const q = new URLSearchParams(location.search),
      say = q.get('say'),
      plan = q.get('plan'),
      m = location.pathname.match(/^\/(invite|reset)\/([\w-]+)$/);
    if (say) this.say(say);
    if (plan && Object.hasOwn(PLANS, plan)) sessionStorage.setItem('plan', plan);
    // Someone came from the admin pages to log in, and goes back there afterwards.
    if (q.get('to') === 'admin') sessionStorage.setItem('to', 'admin');
    if (say || plan || q.has('to')) history.replaceState(null, '', location.pathname);
    if (m?.[1] === 'reset') this.setState({ view: 'signup', auth: 'reset', token: m[2] });
    else if (m)
      this.api('GET', '/auth/invite/' + m[2])
        .then((r) =>
          this.setState({ view: 'signup', auth: 'invite', token: m[2], email: r.email, inviteBiz: r.biz, known: r.known }),
        )
        .catch((e) => {
          this.setState({ view: 'signup', auth: 'login' });
          this.fail(e);
        });
    else if (ENTRY[clean(location.pathname)]) void this.enter();
    else void this.boot();
  }
  /** Sign-up and log-in pages: someone who is already signed in goes straight to their work. */
  async enter() {
    const auth = ENTRY[clean(location.pathname)] || 'login',
      me = await this.api('GET', '/auth/me').catch(() => ({ in: false }));
    if (me.in) return this.boot();
    this.setState({
      view: 'signup',
      auth: me.verify && auth !== 'signup' ? 'verify' : auth === 'verify' ? 'login' : auth,
      email: me.verify || this.state.email,
      asked: me.verify || '',
    });
  }
  componentWillUnmount() {
    this.flushAll();
    this.timers.forEach(clearTimeout);
    clearTimeout(this.tt);
    this.events?.close();
    removeEventListener('popstate', this.back);
    removeEventListener('beforeunload', this.flushAll);
    removeEventListener('keydown', this.keys);
  }
  componentDidUpdate(before: AppProps, was: State) {
    const s = this.state,
      to = this.path(s);
    if (this.props.sample) {
      if (this.props.start !== before.start) this.show();
    } else if (to && s.view !== 'load') {
      // Only when this change is what moved us. Otherwise a link may be on its way to another address.
      const moved = to !== this.path(was) && to !== clean(location.pathname);
      if (moved) history[was.view === 'load' ? 'replaceState' : 'pushState'](null, '', to);
      if (moved || was.view === 'load') document.title = titleOf(to)[0];
      if (was.view === 'setup' && s.view !== 'signup' && s.view !== 'setup') this.offer();
    }
    if (s.view === 'build' && s.bt === 'r' && (was.bt !== 'r' || was.aid !== s.aid || was.view !== 'build')) void this.loadRuns();
  }
  path(s: State) {
    return ['load', 'paused'].includes(s.view)
      ? ''
      : s.view === 'signup'
        ? ['invite', 'reset'].includes(s.auth)
          ? location.pathname
          : { signup: '/signup', forgot: '/reset', verify: '/verify' }[s.auth as string] || '/login'
        : s.view === 'build'
          ? '/automations/' + s.aid
          : s.view === 'autos'
            ? '/automations'
            : s.view === 'settings'
              ? '/settings/' + s.sec
              : s.view === 'lists'
                ? '/leads'
                : '/' + s.view;
  }
  /** What an address in the browser means. */
  place(p: string): State {
    const [a, b] = p.split('/').slice(1),
      names: Row = { automations: b ? 'build' : 'autos', leads: 'lists' },
      v = names[a] || a;
    return v === 'build' && this.state.autos.some((x: Auto) => x.id === b)
      ? { view: 'build', aid: b, wide: false }
      : v === 'settings'
        ? { view: v, sec: b || 'profile' }
        : [
              'home',
              'find',
              'lists',
              'signals',
              'enrich',
              'inbox',
              'tasks',
              'autos',
              'deals',
              'reports',
              'credits',
              'setup',
            ].includes(v)
          ? { view: v }
          : { view: 'home' };
  }
  back = () => {
    if (placeOf(location.pathname) !== 'app') return;
    const auth = ENTRY[clean(location.pathname)];
    if (this.state.view === 'signup') {
      if (auth) this.setState({ auth: auth === 'verify' && !this.state.asked ? 'login' : auth });
    } else if (!['load', 'paused'].includes(this.state.view) && !auth)
      this.setState({ ...this.place(location.pathname), ask: null, dialog: null, panel: '' });
  };
  /** The address changed through a link. Nothing to do when the app changed it by itself. */
  follow() {
    if (!['load', 'paused'].includes(this.state.view) && this.path(this.state) !== clean(location.pathname)) this.back();
  }
  keys = (e: KeyboardEvent) => {
    const s = this.state,
      typing = (e.target as HTMLElement).closest?.('input,textarea,select,[contenteditable]');
    if (e.key === 'Escape' && (s.ask || s.dialog || s.panel || s.gq || s.more))
      this.setState({ ask: null, dialog: null, panel: '', gq: '', more: false });
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !this.props.sample && !s.dialog) {
      const box = document.getElementById('gq');
      if (box) e.preventDefault();
      box?.focus();
    }
  };
  /** Opens the screen the landing page asked for. */
  show() {
    const v = this.props.start || 'home';
    this.setState((s) => ({ view: v, ask: null, dialog: null, panel: '', gq: '', wide: innerWidth > 700, ...SHOW[v]?.(s) }));
  }
  async boot() {
    try {
      const r = await this.api('GET', '/app/boot'),
        raw = r.server.sampleRaw || '';
      if (!this.props.sample && sessionStorage.getItem('to')) {
        sessionStorage.removeItem('to');
        if (r.user.admin) return location.replace('/admin');
      }
      this.setState(
        {
          ...initial(),
          wide: innerWidth > 700,
          toast: this.state.toast,
          raw,
          urls: raw ? 'cedarhomes.example\npalmacademy.example\nlagoonsuites.example' : '',
          ...this.take(r),
          payIn: this.payIn(r),
          ...(this.props.sample ? {} : { type: firstType(r) }),
        },
        () => {
          if (this.props.sample) return this.show();
          this.setState(this.state.onboarded ? this.place(location.pathname) : { view: 'setup' });
          if (this.state.onboarded) this.offer();
        },
      );
      if (!this.props.sample) this.listen();
    } catch (e) {
      this.events?.close();
      if (e instanceof ApiError && e.status === 403) return this.setState({ ...initial(), view: 'paused' });
      if (!(e instanceof ApiError) || e.status !== 401) this.fail(e);
      this.setState((s) => ({ ...initial(), toast: s.toast, view: 'signup', auth: 'login' }));
      if (e instanceof ApiError && e.status === 401) void this.enter();
    }
  }
  /** Their own currency, unless only the other one can be paid with here. */
  payIn(r: Row): Cur {
    const mine = (r.cardCur as Cur) || payCur(),
      other: Cur = mine === 'NGN' ? 'USD' : 'NGN',
      pay = r.server.pay || {};
    return !pay[mine] && pay[other] ? other : mine;
  }
  setCur = (c: Cur) => {
    keepCur(c);
    this.setState({ payIn: c });
  };
  /** Someone picked a plan on the Pricing page before they had an account. This asks once they are in. */
  offer() {
    const plan = sessionStorage.getItem('plan') as PlanId | null;
    if (!plan) return;
    sessionStorage.removeItem('plan');
    const s = this.state,
      p = PLANS[plan],
      price = s.server.prices?.[s.payIn]?.[plan];
    if (!p || s.user.role !== 'Owner' || p.credits <= PLANS[s.plan.id as PlanId].credits) return;
    this.dialog({
      title: 'Move to ' + p.name + '?',
      text:
        p.name +
        ' gives you ' +
        planCredits(plan) +
        (price ? ' for ' + money(price, s.payIn) + ' a month' : '') +
        '. You can stay on Free and change later under Billing.',
      yes: 'Choose ' + p.name,
      no: 'Stay on Free',
      go: () => this.choosePlan(plan),
    });
  }
  /** Changes plan. Returns a sentence when it did not work. */
  choosePlan = async (plan: PlanId): Promise<string | void> => {
    try {
      const r = await this.api('POST', '/app/plan', { plan, cur: this.state.payIn });
      if (r.url) location.href = r.url;
      else this.say(r.say);
    } catch (e) {
      return (e as Error).message;
    }
  };
  async signOut() {
    if (this.props.sample) return this.say('This is a sample, so there is nobody to sign out.');
    await Promise.all([...this.later.keys()].map((k) => this.flush(k)));
    await this.api('POST', '/auth/logout').catch(() => {});
    this.events?.close();
    location.assign('/');
  }
  /** `lost`: news may have been missed, so everything is loaded again. */
  listen(lost = false) {
    this.events?.close();
    let polls = false;
    const es = (this.events = new EventSource('/api/app/events'));
    es.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.polls) polls = true;
      if (d.toast) this.say(d.toast);
      if (d.slices?.length) this.refresh(d.slices);
      if (lost) {
        lost = false;
        this.refresh([
          'settings',
          'conn',
          'credits',
          'reveals',
          'leads',
          'convs',
          'tasks',
          'deals',
          'autos',
          'team',
          'stats',
          'catalog',
          'finds',
        ]);
      }
    };
    es.onerror = () => {
      // On Vercel every answer ends at once, and the browser asks again by itself for what is new.
      if (!polls) lost = true;
      if (es.readyState === EventSource.CLOSED) setTimeout(() => this.events === es && this.listen(true), 10000);
    };
    document.onvisibilitychange = () => {
      if (!polls || this.events !== es) return;
      if (document.hidden) es.close();
      else this.listen(true);
    };
  }
  /** Collects changed parts for a moment, then loads them together. */
  refresh(names: string[]) {
    names.forEach((n) => this.want.add(n));
    clearTimeout(this.wantT);
    this.wantT = setTimeout(async () => {
      const L = [...this.want],
        rest = L.filter((n) => n !== 'catalog'),
        at = this.saves;
      this.want.clear();
      try {
        const [a, b] = await Promise.all([
          rest.length ? this.api('GET', '/app/slices?names=' + rest.join()) : {},
          L.includes('catalog') ? this.api('GET', '/app/catalog') : {},
        ]);
        // Something was saved in the meantime, so this answer may be from before that. Ask again.
        if (at !== this.saves && (L.includes('settings') || L.includes('autos'))) return this.refresh(L);
        this.setState(this.take({ ...a, ...b }));
        if (rest.includes('autos') && this.state.view === 'build' && this.state.bt === 'r') void this.loadRuns();
      } catch (e) {
        // Signed out somewhere else, or the account was paused.
        if (e instanceof ApiError && [401, 403].includes(e.status)) void this.boot();
      }
    }, 60);
  }
  /** Prepares data from the server for the screens, keeping anything that is still being typed. */
  take(r: Row): State {
    const o: State = { ...r };
    if (r.cfg) {
      setZone(r.cfg.tz);
      o.cfg = { ...r.cfg };
      for (const x of [...this.sent, this.saving])
        for (const k of Object.keys(x)) o[k] = k === 'cfg' ? { ...o.cfg, ...x.cfg } : x[k];
    }
    if (r.catalog) {
      this.rowsById = new Map();
      this.tyof = new Map();
      for (const L of Object.values(r.catalog as Record<string, Row[]>))
        for (const x of L) {
          this.rowsById.set(x.id, x);
          this.tyof.set(x.name, x.ty);
        }
    }
    if (r.leads) o.leads = r.leads.map((l: Row) => ({ ...l, sub: subOf(l) }));
    if (r.autos) {
      const mine = new Map<string, Auto>(this.state.autos.map((a: Auto) => [a.id, a]));
      o.autos = r.autos.map((a: Auto) => {
        const m = mine.get(a.id);
        return m && this.later.has('auto:' + a.id) ? { ...a, name: m.name, nodes: m.nodes, edges: m.edges, rules: m.rules } : a;
      });
      for (const [k, m] of mine) if (this.later.has('new:' + k) && !r.autos.some((a: Auto) => a.id === k)) o.autos.push(m);
    }
    return o;
  }
  say = (t: string) => {
    clearTimeout(this.tt);
    this.setState({ toast: t });
    this.tt = setTimeout(() => this.setState({ toast: '' }), Math.max(3200, t.length * 55));
  };
  /** Shows what went wrong and reloads the parts that may now be out of step. */
  fail = (e: unknown, reload: string[] = []) => {
    if (reload.length) this.refresh(reload);
    if (e instanceof ApiError) {
      if (e.status === 401 && !['signup', 'load'].includes(this.state.view)) {
        this.say(e.message);
        void this.boot();
        return;
      }
      if (e.status === 402) this.go('credits');
      this.say(e.message);
    } else {
      console.error(e);
      this.say('Something went wrong. Try again.');
    }
  };
  /** Sends a change to the server. Returns null, after telling the person, when it fails. */
  async send<T = any>(method: string, path: string, body?: unknown, reload: string[] = []): Promise<T | null> {
    try {
      return await this.api<T>(method, '/app' + path, body);
    } catch (e) {
      this.fail(e, reload);
      return null;
    }
  }
  go(v: string, o?: State) {
    if (v === 'conn') {
      v = 'settings';
      o = { sec: 'conn', ...(o || {}) };
    }
    const moved = v !== this.state.view;
    this.setState({ view: v, ask: null, gq: '', panel: '', more: false, ...(o || {}) });
    if (moved && !this.props.sample) scrollTo(0, 0);
  }

  // ---- Saving ----
  delay(key: string, ms: number, run: () => Promise<unknown>) {
    clearTimeout(this.later.get(key)?.t);
    this.later.set(key, { run, t: setTimeout(() => void this.flush(key), ms) });
  }
  async flush(key: string) {
    const x = this.later.get(key);
    if (!x) return;
    clearTimeout(x.t);
    this.saves++;
    await x.run();
    this.saves++;
    if (this.later.get(key) === x) this.later.delete(key);
  }
  flushAll = () => {
    for (const k of [...this.later.keys()]) void this.flush(k);
  };
  /** Changes settings on screen now and saves them shortly after. */
  save(o: State) {
    this.saving = {
      ...this.saving,
      ...o,
      ...(o.cfg || this.saving.cfg ? { cfg: { ...(this.saving.cfg || {}), ...(o.cfg || {}) } } : {}),
    };
    this.setState((s) => ({ ...o, ...(o.cfg ? { cfg: { ...s.cfg, ...o.cfg } } : {}) }));
    if (o.cfg?.tz) setZone(o.cfg.tz);
    this.delay('settings', 500, async () => {
      const b = this.saving;
      this.saving = {};
      if (!Object.keys(b).length) return;
      this.sent.push(b);
      await this.send('PUT', '/settings', b, ['settings']);
      this.sent = this.sent.filter((x) => x !== b);
    });
  }
  tog(k: 'ind' | 'city' | 'level', o: string) {
    const c = this.state.icp;
    this.save({ icp: { ...c, [k]: c[k].includes(o) ? c[k].filter((x: string) => x !== o) : [...c[k], o] } });
  }

  // ---- Leads ----
  score(r: Row) {
    return scoreOf(r, this.state.icp);
  }
  data(ty: string): Row[] {
    return ty === 'web' ? this.state.catalog.web.filter((r: Row) => r.source === 'website') : this.state.catalog[ty];
  }
  everyone(...t: string[]): Row[] {
    return (t.length ? t : ['ppl', 'cmp', 'biz', 'soc']).flatMap((k) => this.data(k));
  }
  row(id: string | null): Row | null {
    return (id && this.rowsById.get(id)) || null;
  }
  av(name: string) {
    return av(name, this.tyof.get(name));
  }
  draftFor(r: Row, tone: string, ch: string) {
    const s = this.state;
    return draftFor(r, tone, ch, { sell: s.sell, sign: s.cfg.sign, ban: s.cfg.ban });
  }
  /** Turns a description into filters and looks for matches. Returns how many filters were understood. */
  search(text: string, extra?: State) {
    const on = this.state.type,
      { type, f, word, site, place } = readSearch(text, on === 'web' ? 'biz' : on),
      real = !this.props.sample;
    this.setState({
      view: 'find',
      type,
      f: { ...this.state.f, [type]: f },
      page: 0,
      sel: [],
      open: null,
      tab: 'all',
      q: text,
      panel: '',
      gq: '',
      ...(real ? { found: { ...this.state.found, [type]: null }, miss: place, lost: '' } : {}),
      ...(extra || {}),
    });
    if (real && !place) void this.look(type, { f, word, site }, { q: text });
    return Object.keys(f).length;
  }
  /** Whether there is somewhere to look for this kind of lead. */
  canFind(type: string): boolean {
    return !!this.props.sample || type === 'web' || !!this.state.server.sources[type];
  }
  /** Asks the lead sources. With `more`, the next page is added to the search that is open. */
  async look(type: string, a: Pick<Asked, 'f' | 'word' | 'site'>, o: { q?: string; more?: string } = {}) {
    if (this.state.user.role === 'Viewer') return this.say('Your role can look at leads, but not search for new ones.');
    if (!this.canFind(type)) return;
    const n = ++this.looks;
    this.setState((s) => ({
      finding: type,
      miss: '',
      lost: '',
      ...(o.more ? {} : { found: { ...s.found, [type]: null }, page: 0, sel: [], tab: 'all' }),
    }));
    try {
      const r = await this.api<Row>('POST', '/app/find', {
        type,
        f: a.f,
        word: a.word,
        site: a.site,
        ...(o.more ? { more: o.more } : {}),
      });
      await this.show1(r, o.q, n);
      if (r.used) this.used(r.used, r.now.credits);
    } catch (e) {
      if (n !== this.looks) return;
      if (e instanceof ApiError && [401, 402].includes(e.status)) this.fail(e);
      else this.setState({ lost: e instanceof ApiError ? e.message : 'We could not reach the server. Check your connection.' });
    }
    if (n === this.looks) this.setState({ finding: '' });
  }
  /** Puts the outcome of a search on the screen, together with the leads in it. */
  async show1(r: Row, q = '', n = this.looks) {
    const { used: _u, again: _a, now, ...found } = r,
      c = await this.api('GET', '/app/catalog');
    if (n !== this.looks) return;
    this.setState((s) => ({
      ...this.take({ ...c, ...now }),
      found: { ...s.found, [found.type]: { ...found, q } },
    }));
  }
  /** Opens an earlier search again. Nothing is looked up, so it is free. */
  async reopen(id: string) {
    const n = ++this.looks,
      r = await this.send<Row>('GET', '/finds/' + id, undefined, ['finds']);
    if (!r) return;
    this.setState({
      view: 'find',
      type: r.type,
      f: { ...this.state.f, [r.type]: r.f },
      ...(r.urls ? { urls: r.urls } : {}),
      q: r.word || r.site || '',
      page: 0,
      sel: [],
      open: null,
      tab: 'all',
      panel: '',
      miss: '',
      lost: '',
      finding: '',
    });
    await this.show1(r, r.word || r.site || '', n).catch((e) => this.fail(e));
  }
  async store(rs: (Row | null)[], name: string) {
    const ids = rs.filter(Boolean).map((r) => r!.id);
    this.setState({ sel: [], panel: '' });
    if (!ids.length) return;
    const r = await this.send('POST', '/leads', { ids, list: name });
    if (r) this.say(r.n ? plural(r.n, 'lead') + ' saved to ' + name : 'Already in your lists');
    return r;
  }
  leadsNow(ids: string[], o: Row, body: Row = o) {
    this.setState({ leads: this.state.leads.map((l: Row) => (ids.includes(l.id) ? { ...l, ...o, at: Date.now() } : l)) });
    void this.send('PATCH', '/leads', { ids, ...body }, ['leads']);
  }
  note(id: string, text: string) {
    this.setState({ lnotes: { ...this.state.lnotes, [id]: text } });
    this.delay('note:' + id, 600, () => this.send('PATCH', '/leads', { ids: [id], note: text }, ['leads']));
  }
  async csv(ids: string[]) {
    const b = await this.send<Blob>('POST', '/csv', { ids });
    if (b) {
      saveFile(b, 'leads.csv');
      this.say('CSV with ' + plural(ids.length, 'lead') + ' is ready');
    }
  }
  request(k: 'email' | 'phone' | 'research', ids: string[]) {
    const s = this.state,
      rs = ids.map((i) => this.row(i)).filter(Boolean) as Row[],
      todo = k === 'research' ? rs.filter((r) => !s.notes[r.id]) : rs.filter((r) => r[k] && !(s.shown[r.id] || {})[k]);
    if (!todo.length) {
      this.say(k === 'research' ? 'Already researched.' : 'Nothing new to show for these leads.');
      return;
    }
    if (todo.length === 1 && k === 'email')
      void this.pay(
        k,
        todo.map((r) => r.id),
      );
    else this.setState({ ask: { k, ids: todo.map((r) => r.id), skip: rs.length - todo.length } });
  }
  async pay(k: 'email' | 'phone' | 'research', ids: string[]) {
    this.setState({ ask: null });
    if (ids.length * PRICE[k] > this.state.credits) {
      this.go('credits');
      this.say('You need ' + num(ids.length * PRICE[k] - this.state.credits) + ' more credits for that.');
      return;
    }
    if (k === 'research' && this.state.server.ai) this.say('Reading about ' + plural(ids.length, 'lead') + '…');
    const r = await this.send('POST', '/pay', { k, ids });
    if (!r) return;
    const { used, missed, ...slices } = r;
    this.setState(this.take(slices));
    this.used(used, slices.credits, missed ? plural(missed, 'lead') + ' had nothing to show, free.' : '');
  }
  used(n: number, left: number, more = '') {
    this.say(
      [n ? plural(n, 'credit') + ' used, ' + num(left) + ' left' : '', more].filter(Boolean).join('. ') || 'Nothing was charged.',
    );
  }

  // ---- Automations ----
  auto(): Auto {
    return this.state.autos.find((a: Auto) => a.id === this.state.aid);
  }
  edit(fn: (a: Auto) => Partial<Auto>) {
    const id = this.state.aid;
    this.setState((s) => ({ autos: s.autos.map((a: Auto) => (a.id === id ? { ...a, ...fn(a) } : a)) }));
    this.delay('auto:' + id, 700, () => this.push(id));
  }
  /** Saves one automation. Saves run one after another so an old version never lands on a new one. */
  push(id: string) {
    return (this.chain = this.chain.then(() => {
      const a = this.state.autos.find((x: Auto) => x.id === id);
      return a && this.send('PUT', '/autos/' + id, { name: a.name, nodes: a.nodes, edges: a.edges, rules: a.rules || {} });
    }));
  }
  snap() {
    const a = this.auto();
    this.setState((s) => ({ hist: [...s.hist.slice(-19), { nodes: a.nodes, edges: a.edges }] }));
  }
  add(name: string, g: Graph | null, rules: Row = {}): string {
    const id = 'a_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16),
      a: Auto = {
        id,
        name,
        on: false,
        prog: 0,
        done: 0,
        rep: 0,
        used: 0,
        nodes: [],
        edges: [],
        rules,
        hits: {},
        ...(g ? { nodes: g.nodes, edges: g.edges } : {}),
      };
    this.setState((s) => ({ autos: [...s.autos, a] }));
    this.later.set('new:' + id, { t: setTimeout(() => {}, 0), run: async () => {} });
    this.chain = this.chain.then(async () => {
      await this.send('POST', '/autos', { id, name, nodes: a.nodes, edges: a.edges, rules }, ['autos']);
      this.later.delete('new:' + id);
    });
    return id;
  }
  create(g: Graph | null, name: string, extra?: State) {
    const id = this.add(name, g);
    this.setState({
      aid: id,
      view: 'build',
      wide: false,
      bt: 'b',
      side: g ? 'block' : 'ai',
      bs: '',
      nid: g && g.nodes[1] ? g.nodes[1].id : null,
      test: null,
      chat: [],
      hist: [],
      zoom: 1,
      ask: null,
      panel: '',
      gq: '',
      prompt: '',
      ...(extra || {}),
    });
    return id;
  }
  openAuto(id: string, o?: State) {
    this.setState({
      view: 'build',
      wide: false,
      aid: id,
      nid: null,
      bt: 'b',
      side: 'block',
      bs: '',
      test: null,
      chat: [],
      hist: [],
      prompt: '',
      zoom: 1,
      ask: null,
      gq: '',
      ...(o || {}),
    });
  }
  costs(a: Graph) {
    return costs(a);
  }
  issues(a: Graph) {
    return issuesOf(a, this.state.conn, (x) => APPS.find((q) => q[0] === x)![1], PLANS[this.state.plan.id as PlanId].calls);
  }
  async live2(a: Auto, on: boolean) {
    await this.flush('auto:' + a.id);
    await this.chain;
    this.setState((s) => ({ autos: s.autos.map((x: Auto) => (x.id === a.id ? { ...x, on } : x)) }));
    return !!(await this.send('POST', '/autos/' + a.id + '/live', { on }, ['autos']));
  }
  async loadRuns() {
    const id = this.state.aid,
      r = await this.api('GET', '/app/autos/' + id + '/runs').catch(() => null);
    if (r) this.setState((s) => ({ runs: { ...s.runs, [id]: r.runs } }));
  }
  async sendTo(a: Auto, ids: string[]) {
    await this.chain;
    const r = await this.send('POST', '/leads/send', { ids, auto: a.id }, ['leads', 'autos']);
    if (r)
      this.say(
        !r.n
          ? 'They are already in “' + a.name + '”'
          : plural(r.n, 'lead') +
              ' sent. Up to ' +
              num(r.n * costs(a)) +
              ' credits.' +
              (r.on ? '' : ' Turn the automation on to start.'),
      );
  }
  pt(e: any) {
    const w = e.currentTarget.closest('[data-b]') || e.currentTarget,
      c = w.querySelector('[data-cv]');
    if (!c) return null;
    const r = c.getBoundingClientRect(),
      s = r.width / c.offsetWidth || 1,
      b = c.parentElement.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / s,
      y: (e.clientY - r.top) / s,
      inside: e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom,
    };
  }
  link(a: string, p: string | number, b: string) {
    const A = this.auto(),
      t = A.nodes.find((n) => n.id === b);
    if (a === b || !t || K[t.k].g === 0) return;
    const seen = [b];
    for (let i = 0; i < seen.length; i++)
      A.edges.forEach((e) => {
        if (e.a === seen[i] && !seen.includes(e.b)) seen.push(e.b);
      });
    if (seen.includes(a)) {
      this.say('That would make an endless loop.');
      return;
    }
    this.snap();
    this.edit((x) => ({ edges: [...x.edges.filter((e) => !(e.a === a && e.p === p)), { a, p, b }] }));
  }
  addNode(k: string, x: number, y: number, from?: string) {
    const A = this.auto(),
      n = mk(k, Math.max(8, x), Math.max(8, y)),
      edges = [...A.edges];
    this.snap();
    if (from && K[k].g !== 0) {
      const f = A.nodes.find((q) => q.id === from),
        p = f && portsOf(f.k).find((q) => !edges.some((e) => e.a === from && e.p === q));
      if (p !== undefined && f) edges.push({ a: from, p, b: n.id });
    }
    this.edit(() => ({ nodes: [...A.nodes, n], edges }));
    this.setState({ nid: n.id, side: 'block' });
  }
  insert(k: string, after: Graph['nodes'][number], v: Row | null, port?: string | number) {
    this.snap();
    const r = insertAfter(this.auto(), k, after, v, port);
    this.edit(() => r.graph);
    this.setState({ nid: r.node.id });
  }
  drop(ids: string[]) {
    const g = removeNodes(this.auto(), ids);
    this.snap();
    this.edit(() => g);
    this.setState({ nid: null });
  }
  /** Carries out a typed instruction. When the built-in rules do not understand it, the AI on the server tries. */
  async command(text: string): Promise<string> {
    const a = this.auto(),
      r = command(a, text, this.state.nid);
    let { reply, graph: g, nid, built } = r as { reply: string; graph?: Graph; nid?: string | null; built?: boolean };
    if (r.missed && this.state.server.ai) {
      const x = await this.send('POST', '/assist', { graph: { nodes: a.nodes, edges: a.edges }, text });
      if (x?.reply) {
        reply = x.reply;
        g = x.graph;
        built = !a.nodes.length;
        nid = null;
      }
    }
    if (g) {
      this.snap();
      this.edit((x) => ({
        nodes: g!.nodes,
        edges: g!.edges,
        ...(built && x.name === 'New automation' ? { name: nameFrom(text) } : {}),
      }));
      this.setState({ nid: nid === undefined ? this.state.nid : nid, test: null, ...(built ? { bt: 'b', prompt: '' } : {}) });
    }
    return reply;
  }
  async chatSend(text: string) {
    const t = (text || '').trim();
    if (!t) return;
    this.setState((s) => ({ chat: [...s.chat, { me: true, text: t }], prompt: '', side: 'ai' }));
    const ans = await this.command(t);
    this.setState((s) => ({ chat: [...s.chat, { me: false, text: ans }], side: 'ai' }));
  }
  async buildNew(text: string) {
    let g = parse(text || '');
    if (!g && text?.trim() && this.state.server.ai) {
      this.say('Building…');
      g = (await this.send('POST', '/assist', { graph: { nodes: [], edges: [] }, text }))?.graph || null;
    }
    if (!g) {
      this.say('Say what should happen, for example “send an email, wait 3 days”.');
      return;
    }
    this.create(g, nameFrom(text));
    this.say('Built ' + g.nodes.length + ' blocks. Check the messages before you turn it on.');
  }
  runTest() {
    const a = this.auto(),
      t = a.nodes.find((n) => K[n.k].g === 0);
    if (!t) {
      this.say('Add a starting block first.');
      return;
    }
    const ids = [t.id];
    let c = t.id;
    for (let i = 0; i < 40; i++) {
      const o = a.edges.filter((x) => x.a === c),
        e = o.find((x) => x.p !== 'n' && x.p !== 'b') || o[0];
      if (!e) break;
      ids.push(e.b);
      c = e.b;
    }
    this.timers.forEach(clearTimeout);
    this.timers = [];
    const slow = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.setState({ test: { ids, i: slow ? 0 : ids.length }, bt: 'b', side: 'block' });
    if (slow)
      ids.forEach((_, i) => this.timers.push(setTimeout(() => this.setState({ test: { ids, i: i + 1 } }), 450 * (i + 1))));
  }

  // ---- Dialogs ----
  dialog(d: DialogProps | null) {
    this.setState({ dialog: d });
  }
  close = () => this.setState({ dialog: null });

  render() {
    const s = this.state;
    if (s.view === 'load')
      return (
        <div className="boot">
          <span className="spin" role="status" aria-label="Loading" />
        </div>
      );
    if (s.view === 'paused')
      return (
        <main className="boot">
          <div className="empty">
            <h1 className="big">Your account is paused</h1>
            <p>
              Nothing is lost: your leads, messages and automations are all kept. Write to us and we will help you open it again.
            </p>
            <div className="wr">
              <a className="b p" href="/contact">
                Contact us
              </a>
              <button type="button" className="b" onClick={() => void this.signOut()}>
                Log out
              </button>
            </div>
          </div>
        </main>
      );
    return (
      <>
        <Shell vm={shell(this)} screen={screens(this)} />
        {s.dialog && <Dialog {...s.dialog} close={this.close} />}
      </>
    );
  }
}
