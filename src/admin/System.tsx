'use client';
import React from 'react';
import { api } from '../api';
import { ago, agoIn } from '../format';
import { Band, Card, CustomerLink, Hold, Pill, cash, useLoad } from './parts';
import { plural } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';

const Line = ({ name, note, children }: React.PropsWithChildren<{ name: React.ReactNode; note?: React.ReactNode }>) => (
  <li>
    <span>
      {name}
      {note && <small>{note}</small>}
    </span>
    {children}
  </li>
);
export function System() {
  const { data: d, error, load } = useLoad('/system'),
    [mail, setMail] = React.useState<{ ok: boolean; say: string } | 'busy' | null>(null);
  const check = async () => {
    setMail('busy');
    try {
      setMail(await api('POST', '/admin/system/mail'));
    } catch (e) {
      setMail({ ok: false, say: (e as Error).message });
    }
  };
  const top = <Band title="System">Whether everything behind Leadyard works, and what is still missing.</Band>;
  if (!d)
    return (
      <>
        {top}
        <Hold error={error} again={load} />
      </>
    );
  return (
    <>
      {top}
      <div className="body">
        {d.testMode && (
          <p className="warn" role="note">
            Test mode is on: customers can take credits and plans without paying. Remove TEST_MODE from the .env file before you
            go live.
          </p>
        )}
        <div className="pair">
          <Card title="Right now">
            <ul className="lines">
              <Line
                name="Database"
                note={d.db ? `${d.db.kind}, “${d.db.name}”` : 'Nothing is kept: the server runs without a database'}
              >
                <Pill tone={d.db && !d.down ? 'green' : 'red'}>{!d.db ? 'None' : d.down ? 'Not answering' : 'Connected'}</Pill>
              </Line>
              <Line
                name="Email"
                note={
                  mail && mail !== 'busy' ? (
                    <span className={mail.ok ? '' : 'bad'} role="status">
                      {mail.say}
                    </span>
                  ) : d.mail.ready ? (
                    'Sends as ' + d.mail.from
                  ) : (
                    'Not set up, so emails are written to the data/outbox folder'
                  )
                }
              >
                {d.mail.ready ? (
                  <button type="button" className="b s" disabled={mail === 'busy'} onClick={() => void check()}>
                    {mail === 'busy' ? 'Checking…' : 'Check it'}
                  </button>
                ) : (
                  <Pill tone="amber">Not set up</Pill>
                )}
              </Line>
              <Line name="Address" note="Used in emails and links">
                <b>{d.url}</b>
              </Line>
              <Line name="Running since" note={`Node ${d.node}, ${d.memory} MB of memory`}>
                <b>{ago(d.up)}</b>
              </Line>
            </ul>
          </Card>
          <Card title="Still to fill in">
            {d.missing.length ? (
              <>
                <ul className="lines">
                  {d.missing.map((m: string) => (
                    <Line key={m} name={m} />
                  ))}
                </ul>
                <p className="fine">Set these in the .env file and restart the server. Each one is explained in .env.example.</p>
              </>
            ) : (
              <p className="quiet">Everything that customers need is filled in.</p>
            )}
          </Card>
        </div>
        <div className="pair">
          {d.services.map((g: Row) => (
            <Card key={g.name} title={g.name}>
              <ul className="lines">
                {g.rows.map((s: Row) => (
                  <Line
                    key={s.key}
                    name={s.name}
                    note={
                      <>
                        {s.by}
                        {!s.on && (
                          <>
                            . Set <code>{s.key}</code>
                          </>
                        )}
                      </>
                    }
                  >
                    <Pill tone={s.on ? 'green' : 'grey'}>{s.on ? 'On' : 'Not set up'}</Pill>
                  </Line>
                ))}
              </ul>
            </Card>
          ))}
          <Card title="Prices">
            <table className="t bare price">
              <thead>
                <tr>
                  <th scope="col">What</th>
                  {d.currencies.map((c: Row) => (
                    <th key={c.id} scope="col" className="r">
                      {c.id === 'NGN' ? 'Naira' : 'US dollars'}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.prices.map((p: Row) => (
                  <tr key={p.name}>
                    <td>{p.name}</td>
                    {p.in.map((n: number, i: number) => (
                      <td key={i} className="r">
                        <b>{cash(n, d.currencies[i].id)}</b>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="fine">
              To change them, set PLAN_PRICES_NGN, PLAN_PRICES_USD, PACK_PRICES_NGN or PACK_PRICES_USD in the .env file.
            </p>
          </Card>
        </div>
        <Card title="Admins">
          <ul className="lines">
            {d.admins.map((a: Row) => (
              <Line key={a.email} name={a.email} note={a.has ? '' : 'Has no confirmed account yet'}>
                <Pill tone={a.two ? 'green' : 'amber'}>{a.two ? 'Two-step sign-in' : 'No two-step sign-in'}</Pill>
              </Line>
            ))}
          </ul>
          <p className="fine">
            Only ADMIN_EMAILS in the .env file decides who is on this list. Turn on two-step sign-in under Settings, Privacy and
            sign-in: these pages reach every account.
          </p>
        </Card>
        {d.broken.length > 0 && (
          <Card title="Connected apps that stopped working">
            <ul className="lines">
              {d.broken.map((k: Row, i: number) => (
                <Line key={i} name={<CustomerLink ws={k.ws} name={k.name} />} note={k.error}>
                  <b>{k.app}</b>
                </Line>
              ))}
            </ul>
          </Card>
        )}
        {d.mails.length > 0 && (
          <Card title="Emails that could not be sent yet">
            <ul className="lines">
              {d.mails.map((m: Row) => (
                <Line key={m.id} name={m.to} note={`Written ${agoIn(m.at)}, tried ${plural(m.tries, 'time')}`}>
                  <Pill tone="amber">Trying again</Pill>
                </Line>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
