'use client';
// The pieces that the admin pages are made of: loading, filters, numbers, charts and lists.
import React from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { api, ApiError } from '../api';
import type { DialogProps } from '../Dialog';
import { av, date, day, monthName } from '../format';
import { num } from '../../shared/leads.ts';

export interface Me {
  name: string;
  email: string;
  two: boolean;
  tz: string;
  currency: string;
  testMode: boolean;
  waiting: { messages: number; removals: number };
}
export interface Desk {
  me: Me;
  go: (path: string) => void;
  say: (t: string) => void;
  ask: (d: DialogProps | null) => void;
  /** Looks again at who this is and what is waiting. */
  check: () => void;
}
export const DeskContext = React.createContext<Desk>(null!);
export const useDesk = () => React.useContext(DeskContext);

/** Reads from the server, again every half minute while the page is in view. The last answer stays until the next is there. */
export function useLoad<T = any>(path: string) {
  const { check } = useDesk(),
    [s, set] = React.useState<{ data: T | null; error: string; path: string }>({ data: null, error: '', path }),
    turn = React.useRef(0),
    load = React.useCallback(async () => {
      const mine = ++turn.current;
      try {
        const data = await api<T>('GET', '/admin' + path);
        if (mine === turn.current) set({ data, error: '', path });
      } catch (e) {
        if (mine !== turn.current) return;
        if (e instanceof ApiError && e.status === 401) return check();
        set((x) => ({ ...x, error: (e as Error).message, path }));
      }
    }, [path, check]);
  React.useEffect(() => {
    void load();
    const t = setInterval(() => document.visibilityState === 'visible' && void load(), 30000);
    return () => {
      clearInterval(t);
      turn.current++;
    };
  }, [load]);
  return { ...s, old: s.path !== path, load };
}
/** Makes a change. The answer is a sentence when it failed, which keeps a question open, and nothing when it worked. */
export function useSend(after?: () => void) {
  const { say, check } = useDesk();
  return async (path: string, body: unknown = {}, method = 'POST'): Promise<string | void> => {
    try {
      const r = await api(method, '/admin' + path, body);
      if (r.say) say(r.say);
      after?.();
      check();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) check();
      return (e as Error).message;
    }
  };
}
/** What is picked above a list. It lives in the address, so going back and sharing a link keep it. */
export function useFilters<K extends string>(start: Record<K, string>) {
  const q = useSearchParams(),
    path = usePathname(),
    f = Object.fromEntries(Object.entries(start).map(([k, v]) => [k, q.get(k) ?? v])) as Record<K, string>,
    set = (o: Partial<Record<K, string>>) => {
      const n = new URLSearchParams();
      // Another filter starts at the first page again.
      for (const [k, v] of Object.entries({ ...f, ...('page' in o ? {} : { page: '0' }), ...o }) as [K, string][])
        if (k in start && v !== start[k]) n.set(k, v);
      history.replaceState(null, '', path + (n.size ? '?' + n : ''));
    };
  return { f, set, query: '?' + new URLSearchParams(f) };
}

// ---- Words and numbers ----
export const cash = (n: number, currency: string) => {
  const digits = Number.isInteger(n) ? 0 : 2;
  try {
    return new Intl.NumberFormat('en', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(n);
  } catch {
    return currency + ' ' + num(n);
  }
};
export const short = (n: number) =>
  n < 10000 ? num(n) : new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
export const KIND: Record<string, string> = {
  email: 'Email addresses',
  phone: 'Phone numbers',
  research: 'AI research',
  enrich: 'Filled-in details',
  wa: 'WhatsApp messages',
  call: 'AI phone calls',
  ai: 'AI writing',
  find: 'New leads found',
};
export const DAYS: [string, string][] = [
  ['7', '7 days'],
  ['30', '30 days'],
  ['90', '3 months'],
  ['365', '12 months'],
];

// ---- Pieces ----
export const Icon = ({ d, size = 18 }: { d: string; size?: number }) => (
  <svg
    aria-hidden="true"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ flex: 'none' }}
  >
    <path d={d} />
  </svg>
);
export const Band = ({ title, children }: React.PropsWithChildren<{ title: string }>) => (
  <section className="band">
    <div>
      <h1>{title}</h1>
      <p>{children}</p>
    </div>
  </section>
);
export const Card = ({
  title,
  side,
  children,
  className = '',
}: React.PropsWithChildren<{ title?: string; side?: React.ReactNode; className?: string }>) => (
  <section className={'c ac ' + className}>
    {title && (
      <div className="ach">
        <h2>{title}</h2>
        {side}
      </div>
    )}
    {children}
  </section>
);
export const Pill = ({
  tone = 'grey',
  children,
}: React.PropsWithChildren<{ tone?: 'grey' | 'green' | 'red' | 'amber' | 'purple' }>) => (
  <span className={'pill ' + tone}>{children}</span>
);
export const Face = ({ name }: { name: string }) => {
  const a = av(name);
  return (
    <span className="av dt" aria-hidden="true" style={{ background: a.abg, borderRadius: '50%', color: '#1B1726' }}>
      {a.ini}
    </span>
  );
};
export const Picks = ({
  label,
  options,
  value,
  pick,
}: {
  label: string;
  options: [string, string][];
  value: string;
  pick: (v: string) => void;
}) => (
  <div className="picks" role="group" aria-label={label}>
    {options.map(([k, name]) => (
      <button key={k} type="button" className="b" aria-pressed={k === value} onClick={() => pick(k)}>
        {name}
      </button>
    ))}
  </div>
);
/** Waits for a short pause in typing before it searches. */
export function Search({ label, value, set }: { label: string; value: string; set: (v: string) => void }) {
  const [t, setT] = React.useState(value),
    last = React.useRef(value);
  React.useEffect(() => {
    if (value !== last.current) setT((last.current = value));
  }, [value]);
  React.useEffect(() => {
    if (t === last.current) return;
    const w = setTimeout(() => set((last.current = t)), 250);
    return () => clearTimeout(w);
  });
  return (
    <input
      className="i find"
      type="search"
      aria-label={label}
      placeholder={label}
      value={t}
      onChange={(e) => setT(e.target.value)}
    />
  );
}
export const Select = ({
  label,
  options,
  value,
  pick,
}: {
  label: string;
  options: [string, string][];
  value: string;
  pick: (v: string) => void;
}) => (
  <select className="i" aria-label={label} value={value} onChange={(e) => pick(e.target.value)}>
    {options.map(([k, name]) => (
      <option key={k} value={k}>
        {name}
      </option>
    ))}
  </select>
);
export function Pager({ page, size, total, go }: { page: number; size: number; total: number; go: (p: number) => void }) {
  if (total <= size && !page) return null;
  const first = page * size + 1;
  return (
    <div className="pager">
      <span>
        {first > total ? 'Nothing on this page' : `${num(first)} to ${num(Math.min(total, first + size - 1))} of ${num(total)}`}
      </span>
      <button type="button" className="b" disabled={!page} onClick={() => go(page - 1)}>
        Back
      </button>
      <button type="button" className="b" disabled={first + size > total} onClick={() => go(page + 1)}>
        Next
      </button>
    </div>
  );
}
/** A number with what it means, and how it compares with the same time before. */
export function Tile({
  label,
  value,
  note,
  now,
  was,
  than,
  hero,
}: {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  now?: number;
  was?: number;
  than?: string;
  hero?: boolean;
}) {
  const diff = now === undefined || was === undefined ? null : now - was,
    pc = diff !== null && was ? Math.round((100 * diff) / was) : null;
  return (
    <div className={hero ? 'tile hero' : 'tile'}>
      <span className="tl">{label}</span>
      <strong>{value}</strong>
      {diff !== null && (
        <span className="td">
          {diff === 0
            ? 'The same as ' + than
            : pc === null
              ? 'Nothing ' + than
              : `${diff > 0 ? '▲' : '▼'} ${num(Math.abs(pc))}% ${diff > 0 ? 'more' : 'less'} than ${than}`}
        </span>
      )}
      {note && <span className="td">{note}</span>}
    </div>
  );
}

export interface Piece {
  at: number;
  n: number;
}
/** The highest line on the axis: a round number just above the largest value. */
const roof = (max: number) => {
  if (max <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 8, 10].map((m) => m * p).find((x) => x >= max)!;
};
/** Columns over time. Hovering, or the arrow keys, read one out. "Show numbers" gives the same as a table. */
export function Columns({
  title,
  unit,
  data,
  show = num,
  none,
}: {
  title: string;
  unit: string;
  data: Piece[];
  show?: (n: number) => string;
  none: string;
}) {
  const [on, setOn] = React.useState<number | null>(null),
    [table, setTable] = React.useState(false),
    box = React.useRef<HTMLDivElement>(null),
    top = roof(Math.max(...data.map((d) => d.n))),
    name = (d: Piece) => (unit === 'month' ? monthName(d.at) : (unit === 'week' ? 'Week from ' : '') + day(d.at)),
    tick = (d: Piece) => (unit === 'month' ? monthName(d.at) : day(d.at)),
    every = Math.ceil(data.length / 5),
    empty = data.every((d) => !d.n),
    move = (e: React.KeyboardEvent, i: number) => {
      const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: data.length - 1 }[e.key];
      if (to === undefined || !data[to]) return;
      e.preventDefault();
      (box.current?.children[to] as HTMLElement).focus();
    };
  return (
    <Card
      title={title}
      side={
        !empty && (
          <button type="button" className="b s" aria-pressed={table} onClick={() => setTable(!table)}>
            {table ? 'Show chart' : 'Show numbers'}
          </button>
        )
      }
    >
      {empty ? (
        <p className="quiet">{none}</p>
      ) : table ? (
        <div className="scroll">
          <table className="t">
            <thead>
              <tr>
                <th scope="col">{unit === 'month' ? 'Month' : unit === 'week' ? 'Week' : 'Day'}</th>
                <th scope="col" className="r">
                  {title}
                </th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.at}>
                  <td>{name(d)}</td>
                  <td className="r">{show(d.n)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="chart">
          <div className="grid" aria-hidden="true">
            {[1, 0.5, 0].map((f) => (
              <span key={f} style={{ bottom: f * 100 + '%' }}>
                <i>{short(top * f)}</i>
              </span>
            ))}
          </div>
          <div className="cols" ref={box} role="group" aria-label={title + ', use the arrow keys to read'}>
            {data.map((d, i) => (
              <button
                key={d.at}
                type="button"
                tabIndex={i === (on ?? data.length - 1) ? 0 : -1}
                aria-label={name(d) + ': ' + show(d.n)}
                onMouseEnter={() => setOn(i)}
                onMouseLeave={() => setOn(null)}
                onFocus={() => setOn(i)}
                onBlur={() => setOn(null)}
                onKeyDown={(e) => move(e, i)}
              >
                <span style={{ height: (100 * d.n) / top + '%', minHeight: d.n ? '3px' : 0 }} />
              </button>
            ))}
          </div>
          {on !== null && data[on] && (
            <div
              className="tip"
              style={{
                left: `clamp(70px, calc(44px + (100% - 44px) * ${(on + 0.5) / data.length}), calc(100% - 70px))`,
                bottom: `calc(28px + ${Math.min(80, (100 * data[on].n) / top)}% * 0.86)`,
              }}
            >
              <strong>{show(data[on].n)}</strong>
              {name(data[on])}
            </div>
          )}
          <div className="ticks" aria-hidden="true">
            {data.map((d, i) => (
              <span key={d.at}>{(data.length - 1 - i) % every === 0 ? <i>{tick(d)}</i> : null}</span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
/** Compares a few things, longest first or in their own order. The number stands beside each bar. */
export const Bars = ({ rows }: { rows: { name: string; n: number }[] }) => {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="bars">
      {rows.map((r) => (
        <li key={r.name}>
          <span>{r.name}</span>
          <span className="tr" aria-hidden="true">
            {r.n > 0 && <i style={{ width: Math.max(1, (100 * r.n) / max) + '%' }} />}
          </span>
          <b>{num(r.n)}</b>
        </li>
      ))}
    </ul>
  );
};
/** What a page shows while it waits, or when it cannot be read. */
export const Hold = ({ error, again }: { error: string; again: () => void }) => (
  <div className="body">
    {error ? (
      <section className="c">
        <div className="empty" role="alert">
          <h2>This did not load</h2>
          <p>{error}</p>
          <button type="button" className="b p" onClick={again}>
            Try again
          </button>
        </div>
      </section>
    ) : (
      <div className="empty" role="status" aria-label="Loading">
        <span className="spin" aria-hidden="true" />
      </div>
    )}
  </div>
);
/** One customer in a list: opens their page. */
export const CustomerLink = ({ ws, name, gone }: { ws: string | null; name: string; gone?: boolean }) => {
  const { go } = useDesk();
  return ws && !gone ? (
    <a
      className="nm"
      href={'/admin/customers/' + ws}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        go('customers/' + ws);
      }}
    >
      {name}
    </a>
  ) : (
    <span className="none">{name}</span>
  );
};
export { date };
