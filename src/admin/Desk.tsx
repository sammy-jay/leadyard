'use client';
// API keys, messages from the Contact page, removal requests, and the log of what admins did.
import React from 'react';
import { ago, agoIn } from '../format';
import { Band, Card, CustomerLink, Hold, Pager, Picks, Pill, Search, date, useDesk, useFilters, useLoad, useSend } from './parts';
import { num } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';

export function Keys() {
  const { ask } = useDesk(),
    { f, set, query } = useFilters({ q: '' }),
    { data: d, error, old, load } = useLoad('/keys' + query),
    send = useSend(load);
  return (
    <>
      <Band title="API keys">
        Keys that customers made to reach Leadyard from their own systems. The full key is never shown, not even here.
      </Band>
      <div className="body">
        <div className="flt">
          <Search label="Customer or last four letters" value={f.q} set={(q) => set({ q })} />
        </div>
        {!d ? (
          <Hold error={error} again={load} />
        ) : (
          <div className={old ? 'old' : ''}>
            <Card>
              {d.rows.length ? (
                <table className="t rows bare roomy">
                  <thead>
                    <tr>
                      <th scope="col">Customer</th>
                      <th scope="col">Key</th>
                      <th scope="col">Works</th>
                      <th scope="col">Last used</th>
                      <th scope="col">Made</th>
                      <th scope="col">
                        <span className="vh">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.rows.map((k: Row) => (
                      <tr key={k.id}>
                        <td className="m1">
                          <CustomerLink ws={k.ws} name={k.customer} />
                        </td>
                        <td className="mw">
                          {k.name} <span className="td">ends in {k.mask.slice(-4)}</span>
                        </td>
                        <td>
                          <Pill tone={k.works ? 'green' : 'grey'}>{k.works ? 'Yes' : 'Not on this plan'}</Pill>
                        </td>
                        <td className="gy" data-l="Last used:">
                          {k.used ? ago(k.used) : 'Never'}
                        </td>
                        <td className="mx">{date(k.created)}</td>
                        <td className="r m2">
                          <button
                            type="button"
                            className="b s"
                            onClick={() =>
                              ask({
                                title: `Turn off ${k.name} of ${k.customer}?`,
                                text: 'Whatever uses this key stops working at once. They can make a new one.',
                                yes: 'Turn off',
                                danger: true,
                                go: () => send('/keys/' + k.id, {}, 'DELETE'),
                              })
                            }
                          >
                            Turn off
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="empty">
                  <h2>{f.q ? 'No key fits this' : 'No API keys yet'}</h2>
                  <p>{f.q ? 'Try the name of the customer.' : 'Customers on the Agency plan can make them in their Settings.'}</p>
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </>
  );
}

export function Messages() {
  const { ask, say } = useDesk(),
    { f, set, query } = useFilters({ state: '' }),
    { data: d, error, old, load } = useLoad('/messages' + query),
    send = useSend(load),
    mark = async (m: Row) => {
      const bad = await send('/messages/' + m.id, { done: !m.done });
      if (bad) say(bad);
    };
  return (
    <>
      <Band title="Messages">What people write on the Contact page, and requests to be removed that need a person to check.</Band>
      <div className="body">
        {!d ? (
          <Hold error={error} again={load} />
        ) : (
          <>
            {d.removals.length > 0 && (
              <Card title="Removal requests">
                <ul className="lines wide">
                  {d.removals.map((r: Row) => (
                    <li key={r.id}>
                      <span>
                        <strong className="b6">{r.what}</strong>
                        <small>
                          Asked by {r.name}, {r.email}, {agoIn(r.at)}. Their address does not match the details, so check who they
                          are first. Answer before {date(r.until)}.
                        </small>
                      </span>
                      <span className="wr">
                        <button
                          type="button"
                          className="b s"
                          onClick={() =>
                            ask({
                              title: `Delete ${r.what}?`,
                              text: `Every record with these details is deleted for all customers and cannot come back. ${r.name} is told by email.`,
                              yes: 'Delete the details',
                              danger: true,
                              go: () => send(`/removals/${r.id}/yes`),
                            })
                          }
                        >
                          Delete the details
                        </button>
                        <button
                          type="button"
                          className="b s"
                          onClick={() =>
                            ask({
                              title: 'Close this request?',
                              text: 'Nothing is deleted and nobody is told. Answer them yourself if they should know why.',
                              yes: 'Close it',
                              go: () => send(`/removals/${r.id}/no`),
                            })
                          }
                        >
                          Turn down
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            <div className="flt">
              <Picks
                label="Messages"
                options={[
                  ['', 'To answer'],
                  ['done', 'Answered'],
                ]}
                value={f.state}
                pick={(state) => set({ state })}
              />
            </div>
            <div className={old ? 'stack old' : 'stack'} aria-busy={old}>
              {d.rows.map((m: Row) => (
                <Card key={m.id} className="msg">
                  <h2>{m.topic}</h2>
                  <small>
                    {m.name}, {m.email}, {agoIn(m.at)}
                  </small>
                  <p>{m.text}</p>
                  <div className="wr">
                    <a
                      className="b p"
                      href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Re: ' + m.topic)}`}
                    >
                      Answer by email
                    </a>
                    <button type="button" className="b" onClick={() => void mark(m)}>
                      {m.done ? 'Not answered yet' : 'Mark as answered'}
                    </button>
                    {m.ws && (
                      <a className="b" href={'/admin/customers/' + m.ws}>
                        Open the customer
                      </a>
                    )}
                  </div>
                </Card>
              ))}
              {!d.rows.length && (
                <Card>
                  <div className="empty">
                    <h2>{f.state ? 'Nothing answered yet' : 'Nothing to answer'}</h2>
                    <p>
                      {f.state ? 'Messages you mark as answered move here.' : 'New messages from the Contact page appear here.'}
                    </p>
                  </div>
                </Card>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}

export function Log() {
  const { f, set, query } = useFilters({ page: '0' }),
    { data: d, error, old, load } = useLoad('/log' + query);
  return (
    <>
      <Band title="Admin log">Everything an admin changed: who, when and why. Nobody can edit it here.</Band>
      <div className="body">
        {!d ? (
          <Hold error={error} again={load} />
        ) : (
          <div className={old ? 'old' : ''}>
            <Card>
              <table className="t rows bare roomy">
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col">What</th>
                    <th scope="col">Who it was about</th>
                    <th scope="col">Details</th>
                    <th scope="col">Admin</th>
                  </tr>
                </thead>
                <tbody>
                  {d.rows.map((l: Row) => (
                    <tr key={l.id}>
                      <td className="gy nw">{ago(l.at, { clock: true })}</td>
                      <td className="m1">
                        <strong className="b6">{l.what}</strong>
                        {!!l.n && <span className="none"> {(l.n > 0 ? '+' : '') + num(l.n)}</span>}
                      </td>
                      <td>{l.target && <CustomerLink ws={l.ws} name={l.target} />}</td>
                      <td className="mw">
                        {l.detail}
                        {l.why && <small>{l.why}</small>}
                      </td>
                      <td className="gy">{l.email}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager page={Number(f.page) || 0} size={d.size} total={d.total} go={(p) => set({ page: String(p) })} />
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
