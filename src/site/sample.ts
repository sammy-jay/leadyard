// Stands in for the server when the app runs on the landing page. Changes stay in this browser tab, and nothing is sent.
import { ApiError } from '../api';
import { DEF, K, PRICE, issuesOf } from '../../shared/blocks.ts';
import { APPS, noticed, plural, slug, TYPES } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';

const no = (m: string, status = 400): never => {
  throw new ApiError(m, status);
};
const REAL = 'This is a sample. Start free to do that for real.';
/** The dates were right when the server made the sample. This keeps "2 hours ago" true a little later. */
function shift(v: any, by: number): any {
  if (typeof v === 'number') return v > 1.5e12 && v < 1e13 ? v + by : v;
  if (Array.isArray(v)) return v.map((x) => shift(x, by));
  return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shift(x, by)])) : v;
}
let n = 0;
const id = (p: string) => p + '_s' + ++n;

export class Sample {
  d: Row;
  rows = new Map<string, Row>();
  hidden: Record<string, [string, string]>;
  /** The app sets this to hear about changes, as it would from the server. */
  changed: () => void = () => {};
  constructor({ hidden, ...d }: Row) {
    const newest = Math.max(...d.log.map((x: Row) => x.at), ...d.convs.map((x: Row) => x.at));
    this.d = shift(d, Math.max(0, Date.now() - newest - 12e5));
    this.hidden = hidden;
    Object.values(this.d.catalog as Record<string, Row[]>)
      .flat()
      .forEach((r) => this.rows.set(r.id, r));
  }
  api = async (method: string, path: string, body: Row = {}): Promise<any> => {
    const p = path.split('?')[0].replace(/^\/app/, '');
    if (method === 'GET') {
      if (p === '/boot') return structuredClone(this.d);
      if (p === '/catalog') return { catalog: this.d.catalog };
      if (p.endsWith('/runs')) return { runs: this.runs(p.split('/')[2]) };
      const { catalog: _, ...rest } = this.d;
      return structuredClone(rest);
    }
    const [, a, b, c] = p.split('/'),
      f = this.on[method + ' ' + a + (c ? '/' + c : '')] || this.on[method + ' ' + a + '/' + b],
      r = f ? f(structuredClone(body), b) : no(REAL);
    this.changed();
    return r ?? { ok: true };
  };
  spend(price: number, kind: string, what: string, place: string) {
    const d = this.d;
    if (!price) return;
    if (price > d.credits) no('You need ' + (price - d.credits) + ' more credits for that.', 402);
    d.credits -= price;
    d.log = [{ at: Date.now(), what, place, n: price, kind }, ...d.log].slice(0, 10);
    const by = d.usedBy.find((x: Row) => x.kind === kind);
    if (by) by.n += price;
    else d.usedBy.push({ kind, n: price });
    d.usedBy.sort((x: Row, y: Row) => y.n - x.n);
  }
  part = (...names: string[]) => structuredClone(Object.fromEntries(names.map((k) => [k, this.d[k]])));
  lead = (x: string): Row | undefined => this.d.leads.find((l: Row) => l.id === x);
  line(x: string, t: string, c: string) {
    const l = this.lead(x);
    if (l) Object.assign(l, { at: Date.now(), line: [...l.line, { t, c, at: Date.now() }] });
  }
  runs(auto: string) {
    const a = this.d.autos.find((x: Row) => x.id === auto),
      steps = a?.nodes.filter((x: Row) => K[x.k].g !== 0) || [];
    return steps.length
      ? this.d.leads.slice(0, Math.min(8, a.prog + a.done)).map((l: Row, i: number) => ({
          name: l.name,
          at: Date.now() - (i * 97 + 12) * 6e4,
          step: i % 3 === 2 ? 'Finished' : K[steps[(i * 2) % steps.length].k].name,
          res: i % 3 === 2 ? 'Replied' : 'Waiting',
          c: i % 4,
        }))
      : [];
  }
  say(conv: Row, text: string) {
    conv.msgs.push([2, text, 'test']);
    Object.assign(conv, { unread: false, sent: true, at: Date.now() });
    return { status: 'test', ...this.part('convs') };
  }
  on: Record<string, (b: Row, x: string) => any> = {
    'PUT settings': ({ cfg, ...rest }) => {
      Object.assign(this.d, rest);
      Object.assign(this.d.cfg, cfg);
    },
    'POST find': () => ({ n: 0, from: '' }),
    'POST pay': ({ k, ids }: Row) => {
      const kind = k as 'email' | 'phone' | 'research',
        at = kind === 'phone' ? 1 : 0,
        todo = (ids as string[]).filter((x) => (kind === 'research' ? !this.d.notes[x] : this.hidden[x]?.[at])),
        price = todo.length * PRICE[kind],
        names = { email: ['Showed ', 'email address'], phone: ['Showed ', 'phone number'], research: ['Researched ', 'lead'] }[
          kind
        ];
      this.spend(price, kind, names[0] + plural(todo.length, names[1]).replace(/addresss$/, 'addresses'), 'Search');
      for (const x of todo)
        if (kind === 'research') this.d.notes[x] = noticed(this.rows.get(x)!);
        else (this.d.shown[x] ||= {})[kind] = this.hidden[x][at];
      return { used: price, missed: ids.length - todo.length, ...this.part('shown', 'notes', 'credits', 'log', 'usedBy') };
    },
    'POST searches': (b) => {
      this.d.searches.unshift({ id: id('s'), ...b, alert: true });
    },
    'PATCH searches': (b, x) => {
      Object.assign(
        this.d.searches.find((q: Row) => q.id === x)!,
        b,
      );
    },
    'POST scan': (b) => {
      const hosts = String(b.urls).match(/[a-z0-9-]+\.example/gi) || no('The sample only reads the websites already in the box.');
      let k = 0;
      for (const h of hosts!)
        for (const [u, page, role] of [
          ['hello', 'Contact page', 'General'],
          ['sales', 'Footer', 'Sales'],
          ['support', 'About page', 'Support'],
        ]) {
          if (this.d.catalog.web.some((r: Row) => r.site === h && r.page === page && r.source === 'website')) continue;
          const r = { id: id('w'), ty: 'web', name: role + ' contact', site: h, page, role, ind: '', city: '', sig: '', age: 0 };
          this.hidden[r.id] = [u + '@' + h, ''];
          const row = { ...r, email: true, phone: false, source: 'website', url: 'https://' + h };
          this.d.catalog.web.push(row);
          this.rows.set(r.id, row);
          k++;
        }
      return { n: k };
    },
    'POST leads': ({ ids, list }: Row) => {
      const fresh = (ids as string[]).filter((x) => !this.lead(x) && this.rows.has(x));
      this.d.leads.unshift(
        ...fresh.map((x) => {
          const { title, comp, ind, size, city, plat, fol, site, ty, name } = this.rows.get(x)!;
          return {
            ...{ id: x, ty, name, list, status: 'New', auto: '', note: '', at: Date.now() },
            ...{ line: [{ t: 'Saved to ' + list, c: '#C3B1FF', at: Date.now() }], title, comp, ind, size, city, plat, fol, site },
          };
        }),
      );
      return { n: fresh.length };
    },
    'PATCH leads': ({ ids, optIn: _, ...o }: Row) => {
      for (const x of ids) if (this.lead(x)) Object.assign(this.lead(x)!, o, { at: Date.now() });
    },
    'DELETE leads': ({ ids }: Row) => {
      this.d.leads = this.d.leads.filter((l: Row) => !ids.includes(l.id));
    },
    'POST leads/send': ({ ids, auto }: Row) => {
      const a = this.d.autos.find((x: Row) => x.id === auto) || no('That automation no longer exists.', 404);
      if (!a.nodes.length) no('That automation is still empty.');
      const go = (ids as string[]).filter((x) => this.lead(x) && this.lead(x)!.auto !== a.name);
      go.forEach((x) => (this.lead(x)!.auto = a.name));
      a.prog += go.length;
      return { n: go.length, on: a.on };
    },
    'POST csv': ({ ids }: Row) => {
      const cell = (v: unknown) => '"' + String(v ?? '').replace(/"/g, '""') + '"',
        rows = (ids as string[]).map((x) => {
          const r = this.rows.get(x) || {},
            s = this.d.shown[x] || {};
          return [r.name, r.title, r.comp, TYPES[r.ty]?.name, r.ind, r.city, s.email, s.phone, this.lead(x)?.status].map(cell);
        });
      return new Blob(
        ['\ufeff', [['Name', 'Title', 'Company', 'Type', 'Industry', 'City', 'Email', 'Phone', 'Status'], ...rows].join('\r\n')],
        {
          type: 'text/csv',
        },
      );
    },
    'POST import/check': ({ lines }: Row) => ({
      rows: (lines as string[]).map((given) => {
        const name = given.split(',')[0].trim().toLowerCase(),
          all = [...this.rows.values()],
          hit =
            all.find((r) => r.name.toLowerCase() === name) ||
            all.find((r) => r.ty === 'cmp' && slug(r.name) === slug(name.split('.')[0]));
        return { given, id: hit?.id || null };
      }),
    }),
    'POST import/fill': ({ ids, rows, name }: Row) => {
      const todo = [...new Set(ids as string[])],
        price = todo.length * PRICE.enrich;
      this.spend(price, 'enrich', 'Filled in ' + plural(todo.length, 'row'), 'Import a list');
      for (const x of todo) this.d.shown[x] = { email: this.hidden[x]?.[0] || null, phone: this.hidden[x]?.[1] || null };
      this.d.imports.unshift({ a: name || 'Pasted list', b: Date.now(), c: rows, d: todo.length, e: price });
      return { used: price, ...this.part('shown', 'credits', 'log', 'usedBy', 'imports') };
    },
    'POST convs/send': ({ text }: Row, x) => {
      const c = this.d.convs.find((q: Row) => q.id === x)!;
      if (c.ch === 'WhatsApp') this.spend(1, 'wa', 'Sent a WhatsApp message', 'Inbox');
      return this.say(c, text);
    },
    'POST convs/book': (_, x) =>
      this.say(
        this.d.convs.find((q: Row) => q.id === x)!,
        'I am free at these times:\n1. Tomorrow at 10:00\n2. Tomorrow at 14:00\n3. The day after at 11:00\nWhich one suits you?',
      ),
    'POST shorten': ({ text }: Row) => ({
      text: String(text).split('. ')[0].replace(/[.?]$/, '') + '. Shall we talk tomorrow at 11:00?',
    }),
    'POST tasks': (b) => {
      this.d.tasks.unshift({
        id: id('t'),
        kind: b.kind,
        who: b.who,
        what: b.what,
        due: 'Today',
        auto: '',
        text: b.text,
        done: false,
      });
    },
    'POST tasks/finish': ({ text }: Row, x) => {
      const t = this.d.tasks.find((q: Row) => q.id === x)!;
      Object.assign(t, { done: true, text });
      return { status: ['Email', 'WhatsApp'].includes(t.kind) ? 'test' : '' };
    },
    'POST tasks/skip': ({ text }: Row, x) => {
      Object.assign(
        this.d.tasks.find((q: Row) => q.id === x)!,
        { due: 'Tomorrow', text },
      );
    },
    'POST deals': (b) => {
      this.d.deals.unshift({ id: id('d'), name: b.name, val: 0, stage: 'Interested', next: b.next, days: 0 });
    },
    'PATCH deals': (b, x) => {
      const d = this.d.deals.find((q: Row) => q.id === x)!;
      if (b.stage && b.stage !== d.stage) b.next = 'Moved to ' + b.stage.toLowerCase();
      Object.assign(d, b, { days: 0 });
    },
    'POST autos': (b) => {
      this.d.autos.push({ ...b, on: false, prog: 0, done: 0, rep: 0, used: 0, rules: b.rules || {}, hits: {} });
    },
    'PUT autos': (b, x) => {
      Object.assign(this.d.autos.find((a: Row) => a.id === x) || {}, b);
    },
    'DELETE autos': (_, x) => {
      this.d.autos = this.d.autos.filter((a: Row) => a.id !== x);
    },
    'POST autos/live': ({ on }: Row, x) => {
      const a = this.d.autos.find((q: Row) => q.id === x)!,
        bad = on && issuesOf(a, this.d.conn, (q) => APPS.find((y) => y[0] === q)![1])[0];
      if (bad) no(bad.text + ' before turning this on.');
      a.on = on;
    },
    'POST autos/rewrite': ({ k, msg }: Row, x) => {
      this.spend(1, 'ai', 'AI rewrote a message', this.d.autos.find((a: Row) => a.id === x)?.name || 'Automation');
      const first = DEF[k]?.msg || '';
      return {
        msg:
          msg === first
            ? 'Hello {first name}, {research}\n\nMay I show you a short example for {business}?\n\n{your name}'
            : first,
        used: 1,
      };
    },
    'POST assist': () => ({ reply: '' }),
    'POST team': ({ email }: Row) => {
      if (this.d.team.some((m: Row) => m.mail.startsWith(email))) no('They are already on your team.', 409);
      const name = String(email).split('@')[0];
      this.d.team.push({ id: id('m'), name, mail: email + ', invited', role: 'Member', cap: '200', used: 0 });
      return {};
    },
    'PATCH team': (b, x) => {
      Object.assign(
        this.d.team.find((m: Row) => m.id === x)!,
        b,
      );
    },
    'DELETE team': (_, x) => {
      this.d.team = this.d.team.filter((m: Row) => m.id !== x);
    },
    'POST keys': () => {
      const end = Math.random().toString(16).slice(2, 6);
      this.d.keys.push({ id: id('k'), name: 'Key ' + (this.d.keys.length + 1), mask: 'ly_live_••••••••' + end, used: null });
      return { key: 'ly_live_sample_only_' + end };
    },
    'DELETE keys': (_, x) => {
      this.d.keys = this.d.keys.filter((k: Row) => k.id !== x);
    },
    'POST conns': ({ mode }: Row, x) => {
      if (mode !== 'test') no('This is a sample, so real accounts stay out of it. Use test mode here.');
      this.d.conn[x] = 'test';
    },
    'DELETE conns': (_, x) => {
      delete this.d.conn[x];
    },
    'POST test/inbound': (b) => {
      const pid = b.prospect || null;
      this.d.convs.unshift({
        ...{ id: id('c'), pid, who: b.name, ch: b.ch, at: Date.now(), want: 'Question', sum: String(b.text).slice(0, 140) },
        ...{
          draft: 'Thank you for writing. Shall we talk tomorrow at 11:00?',
          unread: true,
          sent: false,
          msgs: [[0, b.text, 'in']],
        },
      });
      if (pid) {
        Object.assign(this.lead(pid) || {}, { status: 'Replied' });
        this.line(pid, 'Replied', '#FFC83D');
      }
    },
    'POST credits/buy': (b) => {
      this.d.credits += b.n;
      this.d.maxC = Math.max(this.d.maxC, this.d.credits);
      return { added: b.n };
    },
  };
}
