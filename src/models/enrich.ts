import type { App } from '../App';
import { ctx } from './ctx';
import type { EmptyInfo } from '../views/Empty';
import { IC, PRICE } from '../../shared/blocks.ts';
import { MAXROWS, cells } from '../../shared/rows.ts';
import { plural } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';
import { ago } from '../format';

export function enrich(app: App) {
  const { s, set } = ctx(app);
  const split = (raw: string): string[] =>
      raw
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        // One more than the limit, because the first line can be the names of the columns.
        .slice(0, MAXROWS + 1),
    check = async (raw: string) => {
      if (s.busy || !split(raw).length) return;
      set({ busy: true });
      const r = await app.send('POST', '/import/check', { lines: split(raw) });
      if (r) {
        const { rows, ...more } = r;
        if (rows.some((x: Row) => x.id && !app.row(x.id)))
          await app
            .api('GET', '/app/catalog')
            .then((c) => app.setState(app.take(c)))
            .catch(() => {});
        app.setState({ ...app.take(more), erows: rows, est: 1 });
      }
      set({ busy: false });
    };
  const lines = split(s.raw),
    rows = (s.erows as Row[]).map((x) => ({ given: x.given as string, own: !!x.own, r: app.row(x.id) })),
    hit = rows.filter((x) => x.r),
    /** Rows with an email address or phone number are the customer's own contacts, so they are free. */
    pays = hit.filter((x) => !x.own),
    mine = hit.length - pays.length,
    cost = pays.length * PRICE.enrich,
    fill = () => app.send('POST', '/import/fill', { ids: hit.map((x) => x.r!.id), rows: rows.length, name: s.ename });
  const read = (f?: File) => {
    if (!f) return;
    void f.text().then((t) => {
      const all = t
          .replace(/^\ufeff/, '')
          .split(/\r?\n/)
          .filter((x) => x.trim()),
        raw = all.slice(0, MAXROWS + 1).join('\n');
      if (/[\u0000-\u0008]/.test(raw.slice(0, 2000)))
        return app.say('That is not a text file. Save your spreadsheet as CSV first.');
      set({ raw, ename: f.name.replace(/\.\w+$/, '').slice(0, 80) });
      app.say('Read ' + f.name + (all.length > MAXROWS + 1 ? '. Using the first ' + MAXROWS + ' rows.' : ''));
      void check(raw);
    });
  };
  const got = (r: Row, k: string) => (s.shown[r.id] || {})[k] || 'None',
    dupe = hit.filter((x) => s.leads.some((l) => l.id === x.r!.id)).length;
  const start: EmptyInfo = {
    icon: IC.enrich,
    title: 'Bring the people you already know',
    text: 'Paste a list on this page, or choose a CSV file from a spreadsheet.',
    steps: [
      'Rows with an email address or phone number are saved as they are, for free.',
      'Rows with only a name or a website are looked up. You see how many we found before you pay.',
      'Save them to a list, then write to them or put them in an automation.',
    ],
  };
  return {
    start,
    eBusy: s.busy as boolean,
    eCan: lines.length > 0 && !s.busy,
    eMine: mine > 0 && !pays.length,
    eNoOld: !s.imports.length,
    eOnlyMine: async () => {
      const list = s.ename.trim() || 'Imported';
      if (
        (await fill()) &&
        (await app.store(
          hit.map((x) => x.r),
          list,
        ))
      )
        app.go('lists', { cur: list });
    },
    eMineText: 'Save ' + plural(hit.length, 'lead'),
    drop: (e) => {
      e.preventDefault();
      read(e.dataTransfer.files[0]);
    },
    eSum: [
      ...(mine ? [[mine, 'yours, free']] : []),
      ...(pays.length || !mine ? [[pays.length, s.est === 2 ? 'filled in' : 'found']] : []),
      [rows.length - hit.length, 'not found, free'],
      [dupe, 'already saved'],
    ].map(([n, k]) => ({ n, k })),
    eOld: s.imports.map((x: Row) => ({ ...x, b: ago(x.b) })),
    pickFile: (e) => {
      read(e.target.files?.[0]);
      e.target.value = '';
    },
    raw: s.raw,
    setRaw: (e) => set({ raw: e.target.value, est: 0, erows: [], ename: '' }),
    check: () => check(s.raw),
    e0: s.est === 0,
    e1: s.est === 1,
    e2: s.est === 2,
    eReady: s.est > 0,
    eCost: 'Fill in ' + plural(pays.length, 'row') + ', ' + plural(cost, 'credit'),
    ePay: pays.length > 0,
    eGo: async () => {
      if (!hit.length) return;
      const r = await fill();
      if (r) {
        const { used, ...more } = r;
        app.setState({ ...app.take(more), est: 2 });
        app.used(used, r.credits);
      }
    },
    eSave: () =>
      app.store(
        hit.map((x) => x.r),
        s.ename.trim() || 'Enriched',
      ),
    eN: plural(lines.length, 'row'),
    eRows: rows.map((x) => {
      const r = x.r,
        d = s.est === 2 || x.own;
      return {
        given: x.own ? r?.name || cells(x.given)[0] : x.given,
        ok: x.own ? (r ? 'Yours, free' : 'Asked not to be contacted') : r ? (d ? 'Filled in' : 'Found') : 'Not found, free',
        tone: r ? '#08683E' : '#5A6272',
        who: r ? [r.title, x.own ? r.comp : ''].filter(Boolean).join(', ') || r.ind : '',
        email: r ? (d ? got(r, 'email') : r.email ? 'Available' : 'None') : '',
        phone: r ? (d ? got(r, 'phone') : r.phone ? 'Available' : 'None') : '',
        city: r ? r.city : '',
        size: r ? r.size || r.rate || '' : '',
      };
    }),
  };
}
export type EnrichVM = ReturnType<typeof enrich>;
