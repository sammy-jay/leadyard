'use client';
// One customer: what they have, who is in it, what they paid and used, and everything an admin can do for them.
import React from 'react';
import { ago, agoIn } from '../format';
import { Bars, Card, Hold, KIND, Pill, Tile, cash, date, short, useDesk, useLoad, useSend } from './parts';
import { PaymentRows, PlanPill, Sums, seenText, useCustomerActions, useUserActions } from './shared';
import { num, plural } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';

export function Customer({ id }: { id: string }) {
  const { data: d, error, load } = useLoad('/customers/' + encodeURIComponent(id));
  return d ? <Sheet x={d} load={load} /> : <Hold error={error} again={load} />;
}
function Sheet({ x, load }: { x: Row; load: () => void }) {
  const { go, say, ask } = useDesk(),
    act = useCustomerActions(x, load),
    openUser = useUserActions(load),
    send = useSend(load),
    live = x.autos.filter((a: Row) => a.live).length,
    keyOff = (k: Row) =>
      ask({
        title: `Turn off ${k.name}?`,
        text: 'Whatever uses this key stops working at once. They can make a new one.',
        yes: 'Turn off',
        danger: true,
        go: () => send('/keys/' + k.id, {}, 'DELETE'),
      });
  return (
    <>
      <section className="band cust">
        <div>
          <button type="button" className="qk" onClick={() => go('customers')}>
            ‹ All customers
          </button>
          <h1>{x.name}</h1>
          <p>
            {[x.person !== x.name && x.person, x.email].filter(Boolean).join(', ')} <PlanPill x={x} />{' '}
            {!x.verified && x.plan !== 'free' && <Pill tone="amber">Email not confirmed</Pill>}
          </p>
        </div>
        <div className="wr">
          <button type="button" className="b p" onClick={act.credits}>
            Change credits
          </button>
          <button type="button" className="b" onClick={act.plan}>
            Change plan
          </button>
          {!x.mine && (
            <button type="button" className="b" onClick={act.pause}>
              {x.paused ? 'Open again' : 'Pause'}
            </button>
          )}
        </div>
      </section>
      <div className="body">
        {x.paused && (
          <p className="warn" role="note">
            Paused since {date(x.paused)}. Nobody in this team can use Leadyard, and nothing is sent or charged.
          </p>
        )}
        <div className="tiles">
          <Tile label="Credits left" value={num(x.credits)} />
          <Tile label="Used in 30 days" value={num(x.used)} />
          <Tile
            label="Paid so far"
            value={<Sums list={x.paid} />}
            note={x.until ? `${x.planName} until ${date(x.until)}${x.next === 'free' ? ', then Free' : ''}` : ''}
          />
          <Tile label="Saved leads" value={short(x.leads)} note={x.deals ? plural(x.deals, 'deal') : ''} />
          <Tile label="Last seen" value={x.seen ? ago(x.seen) : 'Never'} note={'Joined ' + date(x.created)} />
        </div>
        <Card title="People">
          <table className="t rows bare roomy">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Role</th>
                <th scope="col">Sign-in</th>
                <th scope="col">Last seen</th>
                <th scope="col">
                  <span className="vh">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {x.team.map((u: Row) => (
                <tr key={u.email}>
                  <td className="m1">
                    <strong className="b6">{u.name || u.email}</strong>
                    <small>{u.email}</small>
                  </td>
                  <td className="gy">{u.role}</td>
                  <td>
                    <UserPills u={u} />
                  </td>
                  <td className="gy" data-l="Last seen:">
                    {u.joined ? seenText(u.seen) : 'Not yet'}
                  </td>
                  <td className="r m2">
                    {u.joined && (
                      <button type="button" className="b s" onClick={() => openUser(u)} aria-label={'Manage ' + u.email}>
                        Manage
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Payments">
          {x.payments.length ? (
            <PaymentRows rows={x.payments} bare reload={load} />
          ) : (
            <p className="quiet">
              They have not paid for anything yet. If they paid you directly, add it with “Change credits” or “Change plan”.
            </p>
          )}
        </Card>
        <div className="pair">
          <Card title="Credits used, last 30 days">
            {x.byKind.length ? (
              <Bars rows={x.byKind.map((k: Row) => ({ name: KIND[k.kind] || k.kind, n: k.n }))} />
            ) : (
              <p className="quiet">Nothing used in the last 30 days.</p>
            )}
            <p className="fine">
              AI tokens: {num(x.ai.tin)} read, {num(x.ai.tout)} written.
            </p>
          </Card>
          <Card title="Latest uses">
            {x.uses.length ? (
              <ul className="lines">
                {x.uses.map((u: Row, i: number) => (
                  <li key={i}>
                    <span>
                      {KIND[u.kind] || u.kind}
                      <small>{[ago(u.at), u.place, u.who].filter(Boolean).join(', ')}</small>
                    </span>
                    <b>-{num(u.n)}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="quiet">They have not used a credit yet.</p>
            )}
          </Card>
        </div>
        <div className="pair">
          <Card
            title="Automations"
            side={
              live > 0 && (
                <button type="button" className="b s" onClick={act.autosOff}>
                  Turn all off
                </button>
              )
            }
          >
            {x.autos.length ? (
              <ul className="lines">
                {x.autos.map((a: Row) => (
                  <li key={a.id}>
                    <span>
                      {a.name || 'No name'}
                      <small>{a.prog ? plural(a.prog, 'lead') + ' on the way' : 'Nobody in it right now'}</small>
                    </span>
                    <Pill tone={a.live ? 'green' : 'grey'}>{a.live ? 'On' : 'Off'}</Pill>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="quiet">They have not made one yet.</p>
            )}
          </Card>
          <Card title="Connected apps and API keys">
            {x.conns.length + x.keys.length ? (
              <ul className="lines">
                {x.conns.map((k: Row) => (
                  <li key={k.app}>
                    <span>
                      {k.app}
                      <small className={k.error ? 'bad' : ''}>{k.error || k.label}</small>
                    </span>
                    <Pill tone={k.error ? 'red' : k.mode === 'live' ? 'green' : 'grey'}>
                      {k.error ? 'Not working' : k.mode === 'live' ? 'Connected' : 'Test'}
                    </Pill>
                  </li>
                ))}
                {x.keys.map((k: Row) => (
                  <li key={k.id}>
                    <span>
                      {k.name}
                      <small>
                        Ends in {k.mask.slice(-4)}, {k.used ? 'used ' + agoIn(k.used) : 'never used'}
                      </small>
                    </span>
                    <button type="button" className="b s" onClick={() => keyOff(k)}>
                      Turn off
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="quiet">Nothing is connected.</p>
            )}
          </Card>
        </div>
        <div className="pair">
          <Memo key={x.memo} x={x} save={(memo) => send(`/customers/${x.id}/memo`, { memo }).then((bad) => bad && say(bad))} />
          <Card title="What admins did here">
            {x.log.length ? (
              <ul className="lines">
                {x.log.map((l: Row) => (
                  <li key={l.id}>
                    <span>
                      {l.what}
                      <small>{[l.detail, l.why].filter(Boolean).join('. ')}</small>
                      <small>
                        {ago(l.at)}, {l.email}
                      </small>
                    </span>
                    {!!l.n && (
                      <b>
                        {l.n > 0 ? '+' : ''}
                        {num(l.n)}
                      </b>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="quiet">Nothing yet.</p>
            )}
          </Card>
        </div>
        {!x.mine && (
          <Card title="Delete this customer">
            <div className="del">
              <p>
                Deletes the business with all its leads, messages and automations. This cannot be undone, so consider pausing
                first.
              </p>
              <button type="button" className="b red" onClick={act.remove}>
                Delete…
              </button>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
export const UserPills = ({ u }: { u: Row }) => (
  <span className="wr">
    {u.joined === false && <Pill>Invited</Pill>}
    {!!u.blocked && <Pill tone="red">Blocked</Pill>}
    {u.joined !== false && !u.verified && <Pill tone="amber">Email not confirmed</Pill>}
    {u.admin && <Pill tone="purple">Admin</Pill>}
    {u.two && <Pill tone="green">Two-step</Pill>}
    {u.google && <Pill>Google</Pill>}
    {u.joined !== false && u.verified && !u.blocked && !u.admin && !u.two && !u.google && <span className="td">Password</span>}
  </span>
);
function Memo({ x, save }: { x: Row; save: (t: string) => void }) {
  const [t, set] = React.useState<string>(x.memo);
  return (
    <Card title="Your note">
      <form
        className="memo"
        onSubmit={(e) => {
          e.preventDefault();
          save(t);
        }}
      >
        <textarea
          className="i"
          rows={4}
          maxLength={4000}
          aria-label={'Your note about ' + x.name}
          placeholder="Only admins see this."
          value={t}
          onChange={(e) => set(e.target.value)}
        />
        <button type="submit" className="b" disabled={t.trim() === x.memo}>
          Save note
        </button>
      </form>
    </Card>
  );
}
