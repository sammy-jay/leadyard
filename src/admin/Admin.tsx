'use client';
// The frame around the admin pages: who may enter, the menu, questions and messages.
import React from 'react';
import { usePathname } from 'next/navigation';
import { api, ApiError } from '../api';
import { Dialog } from '../Dialog';
import type { DialogProps } from '../Dialog';
import { setZone } from '../format';
import { NotFound } from '../site/NotFound';
import { DeskContext, Icon } from './parts';
import type { Desk, Me } from './parts';
import { Overview } from './Overview';
import { Customers } from './Customers';
import { Customer } from './Customer';
import { Users } from './Users';
import { Payments } from './Payments';
import { Credits } from './Credits';
import { Keys, Log, Messages } from './Desk';
import { System } from './System';
import { IC } from '../../shared/blocks.ts';
import { ADMIN } from '../../shared/pages.ts';
import { SECTION } from '../../shared/sections.ts';
import './admin.css';

type Gate =
  | { state: 'load' | 'login' | 'none' }
  | { state: 'fail'; error: string }
  | { state: 'setup'; email: string }
  | { state: 'confirm'; how: 'password' | 'code' | 'none'; email: string }
  | ({ state: 'in' } & Me);

const USERS =
    'M9 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M3 19c0-3 2.500-5 6-5s6 2 6 5M16 5.500a3 3 0 0 1 0 6M17.500 14.500c2 .6 3.500 2.200 3.500 4.500',
  SHOP = 'M4 9l1.500-5h13L20 9M4 9v11h16V9M4 9c0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0M10 20v-5h4v5',
  CARD = 'M3 6h18v12H3zM3 10h18M7 15h4',
  KEY = 'M8 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 12h9M18 12v4M21 12v3',
  SERVER = 'M4 4h16v7H4zM4 13h16v7H4zM8 7.500h.01M8 16.500h.01';
const NAV: [string, string, [string, string][]][] = [
  ['', SECTION.home, [['', IC.reports]]],
  [
    'People',
    SECTION.find,

    [
      ['customers', SHOP],
      ['users', USERS],
    ],
  ],
  [
    'Money',
    SECTION.close,

    [
      ['payments', CARD],
      ['credits', IC.credits],
      ['keys', KEY],
    ],
  ],
  ['Support', SECTION.reach, [['messages', IC.mail]]],
  [
    'Platform',
    SECTION.account,

    [
      ['system', SERVER],
      ['log', IC.lists],
    ],
  ],
];

export function Admin() {
  const [gate, setGate] = React.useState<Gate>({ state: 'load' }),
    [ask, setAsk] = React.useState<DialogProps | null>(null),
    [toast, setToast] = React.useState(''),
    [more, setMore] = React.useState(false),
    timer = React.useRef<ReturnType<typeof setTimeout>>(undefined),
    path = usePathname(),
    [page, id] = path.split('/').slice(2);
  const check = React.useCallback(async () => {
    try {
      const g = await api<Gate>('GET', '/admin/me');
      if (g.state === 'in') setZone(g.tz);
      setGate(g);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setGate({ state: 'none' });
      // A short loss of connection leaves the page as it is.
      else setGate((x) => (x.state === 'in' ? x : { state: 'fail', error: (e as Error).message }));
    }
  }, []);
  const say = React.useCallback((t: string) => {
      clearTimeout(timer.current);
      setToast(t);
      timer.current = setTimeout(() => setToast(''), Math.max(3500, t.length * 60));
    }, []),
    go = React.useCallback((to: string) => {
      setMore(false);
      history.pushState(null, '', '/admin' + (to ? '/' + to : ''));
      scrollTo(0, 0);
    }, []);
  React.useEffect(() => {
    void check();
    return () => clearTimeout(timer.current);
  }, [check]);
  React.useEffect(() => {
    if (gate.state !== 'none') document.title = 'Admin: ' + (ADMIN[page || ''] || 'Overview');
    // A question belongs to the page it was asked on.
    setAsk(null);
  }, [page, id, gate.state]);
  const desk = React.useMemo<Desk>(
    () => ({ me: (gate.state === 'in' ? gate : {}) as Me, go, say, ask: setAsk, check }),
    [gate, go, say, check],
  );

  if (gate.state === 'none') return <NotFound />;
  if (gate.state !== 'in') return <Door gate={gate} check={check} />;
  const wait = gate.waiting.messages + gate.waiting.removals,
    link = (to: string) => ({
      href: '/admin' + (to ? '/' + to : ''),
      onClick: (e: React.MouseEvent) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        go(to);
      },
      'aria-current': (page || '') === to ? ('page' as const) : undefined,
    }),
    tabs = ['', 'customers', 'payments', 'messages'],
    flat = NAV.flatMap(([, col, L]) => L.map(([k, icon]) => ({ k, icon, col }))),
    sec = flat.find((x) => x.k === (page || ''))?.col || SECTION.home;
  return (
    <DeskContext value={desk}>
      <div className="admin row app" style={{ ['--sec' as string]: sec }}>
        <aside className="side">
          <div className="brand">
            Leadyard<span>Admin</span>
          </div>
          <nav className="nav" aria-label="Admin">
            {NAV.map(([group, col, items]) => (
              <div key={group} className="ng">
                {group && (
                  <span className="gl" style={{ color: col }}>
                    {group}
                  </span>
                )}
                {items.map(([k, icon]) => (
                  <a key={k} {...link(k)} className="it">
                    <Icon d={icon} />
                    <span>{ADMIN[k]}</span>
                    {k === 'messages' && wait > 0 && <b>{wait}</b>}
                  </a>
                ))}
              </div>
            ))}
          </nav>
          <a className="back" href="/home">
            <Icon d="M19 12H5M11 6l-6 6 6 6" />
            Back to Leadyard
          </a>
        </aside>
        <div className="main">
          <header className="top">
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                const q = String(new FormData(e.currentTarget).get('q') || '').trim();
                go('customers' + (q ? '?q=' + encodeURIComponent(q) : ''));
              }}
            >
              <input
                className="i"
                name="q"
                type="search"
                aria-label="Find a customer"
                placeholder="Find a customer by name or email"
              />
            </form>
            {gate.testMode && (
              <span className="pill amber dt" title="Customers can take credits and plans without paying">
                Test mode is on
              </span>
            )}
            <span className="who dt">{gate.email}</span>
            <a className="b" href="/home">
              <span>
                Leave<span className="dt"> admin</span>
              </span>
            </a>
          </header>
          <main>
            {page === 'customers' && id ? (
              <Customer key={id} id={decodeURIComponent(id)} />
            ) : page === 'customers' ? (
              <Customers />
            ) : page === 'users' ? (
              <Users />
            ) : page === 'payments' ? (
              <Payments />
            ) : page === 'credits' ? (
              <Credits />
            ) : page === 'keys' ? (
              <Keys />
            ) : page === 'messages' ? (
              <Messages />
            ) : page === 'system' ? (
              <System />
            ) : page === 'log' ? (
              <Log />
            ) : (
              <Overview />
            )}
          </main>
          {more && (
            <>
              <button type="button" className="shade" aria-label="Close the menu" onClick={() => setMore(false)} />
              <nav className="more" aria-label="All admin pages">
                {flat
                  .filter((x) => !tabs.includes(x.k))
                  .map((x) => (
                    <button key={x.k} type="button" onClick={() => go(x.k)} aria-current={page === x.k ? 'page' : undefined}>
                      <span style={{ background: x.col }}>
                        <Icon d={x.icon} size={19} />
                      </span>
                      {ADMIN[x.k]}
                    </button>
                  ))}
                <button type="button" onClick={() => location.assign('/home')}>
                  <span style={{ background: SECTION.home }}>
                    <Icon d="M19 12H5M11 6l-6 6 6 6" size={19} />
                  </span>
                  Leave admin
                </button>
              </nav>
            </>
          )}
          <nav className="nmob" aria-label="Phone menu">
            {tabs.map((k) => (
              <button key={k} type="button" onClick={() => go(k)} aria-current={(page || '') === k ? 'page' : undefined}>
                <Icon d={flat.find((x) => x.k === k)!.icon} size={21} />
                {ADMIN[k]}
                {k === 'messages' && wait > 0 && <i>{wait}</i>}
              </button>
            ))}
            <button type="button" onClick={() => setMore(!more)} aria-expanded={more}>
              <Icon d="M4 7h16M4 12h16M4 17h16" size={21} />
              More
            </button>
          </nav>
        </div>
      </div>
      {ask && <Dialog key={ask.title} {...ask} close={() => setAsk(null)} />}
      <div role="status" className="toast say">
        {toast && <span>{toast}</span>}
      </div>
    </DeskContext>
  );
}

/** What stands in front of the admin pages until someone has shown that they are an admin. */
function Door({ gate, check }: { gate: Gate; check: () => Promise<void> }) {
  const [secret, setSecret] = React.useState(''),
    [error, setError] = React.useState(''),
    [busy, setBusy] = React.useState(false);
  const enter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api('POST', '/admin/confirm', { secret });
      await check();
    } catch (x) {
      setError((x as Error).message);
      setSecret('');
    }
    setBusy(false);
  };
  if (gate.state === 'load')
    return (
      <div className="boot">
        <span className="spin" role="status" aria-label="Loading" />
      </div>
    );
  return (
    <main className="admin door">
      <section>
        <div className="brand">
          Leadyard<span>Admin</span>
        </div>
        {gate.state === 'login' && (
          <>
            <h1>Log in first</h1>
            <p>Use your own Leadyard account. You come back here afterwards.</p>
            <a className="b p" href="/login?to=admin">
              Log in
            </a>
          </>
        )}
        {gate.state === 'fail' && (
          <>
            <h1>No answer</h1>
            <p role="alert">{gate.error}</p>
            <button type="button" className="b p" onClick={() => void check()}>
              Try again
            </button>
          </>
        )}
        {gate.state === 'setup' && (
          <>
            <h1>Choose who the admin is</h1>
            <p>Nobody can open these pages yet. Add this line to the .env file, then stop the server and start it again.</p>
            <code>ADMIN_EMAILS={gate.email}</code>
            <p>That is the account you are logged in with. For more admins, put a comma between the addresses.</p>
            <a className="b" href="/home">
              Back to Leadyard
            </a>
          </>
        )}
        {gate.state === 'confirm' && gate.how === 'none' && (
          <>
            <h1>Turn on two-step sign-in</h1>
            <p>
              You sign in with Google, so there is no password to check here. Turn on two-step sign-in in Settings, then come
              back.
            </p>
            <a className="b p" href="/settings/safe">
              Open Settings
            </a>
          </>
        )}
        {gate.state === 'confirm' && gate.how !== 'none' && (
          <form onSubmit={enter}>
            <h1>Is it you?</h1>
            <p>From here you can change every account, so we ask once more. It stays open for 12 hours.</p>
            {/* Tells a password manager which password belongs here. */}
            <input type="hidden" name="username" autoComplete="username" value={gate.email} readOnly />
            <label>
              {gate.how === 'code' ? 'Code from your authenticator app' : 'Password for ' + gate.email}
              <input
                className="i"
                autoFocus
                required
                type={gate.how === 'code' ? 'text' : 'password'}
                inputMode={gate.how === 'code' ? 'numeric' : undefined}
                autoComplete={gate.how === 'code' ? 'one-time-code' : 'current-password'}
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
              />
            </label>
            <div role="alert" className="bad">
              {error}
            </div>
            <button type="submit" className="b p" disabled={busy || !secret}>
              {busy ? 'One moment…' : 'Open the admin pages'}
            </button>
            <a href="/home">Back to Leadyard</a>
          </form>
        )}
      </section>
    </main>
  );
}
