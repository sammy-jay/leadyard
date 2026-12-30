'use client';
import React from 'react';
import { Band, Bars, Card, Columns, DAYS, Hold, Picks, Tile, cash, date, short, useDesk, useFilters, useLoad } from './parts';
import { CustomerRows } from './shared';
import { num, plural } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';

const THAN: Record<string, string> = {
  '7': 'in the 7 days before',
  '30': 'in the 30 days before',
  '90': 'in the 3 months before',
  '365': 'in the year before',
};
export function Overview() {
  const { go } = useDesk(),
    { f, set, query } = useFilters({ days: '30' }),
    { data: d, error, old, load } = useLoad('/overview' + query);
  const top = <Band title="Overview">How Leadyard is doing: who joined, who pays, and what they use.</Band>;
  if (!d)
    return (
      <>
        {top}
        <Hold error={error} again={load} />
      </>
    );
  const t = d.todo,
    than = THAN[f.days] || THAN['30'],
    span = DAYS.find(([k]) => k === f.days)?.[1] || '30 days',
    todo: [number, string, string][] = (
      [
        [t.messages, plural(t.messages, 'message') + ' to answer', 'messages'],
        [t.removals, plural(t.removals, 'removal request') + ' to check', 'messages'],
        [t.failed, plural(t.failed, 'payment') + ' failed this week', 'payments?state=failed'],
        [t.late, plural(t.late, 'plan') + ' could not be renewed', 'customers?state=late'],
        [
          t.unconfirmed,
          plural(t.unconfirmed, 'person').replace('persons', 'people') + ' did not confirm their email',
          'users?state=new',
        ],
        [t.broken, plural(t.broken, 'customer') + ' with a connected app that stopped working', 'system'],
        [t.mails, plural(t.mails, 'email') + ' waiting to be sent again', 'system'],
        [t.setup, plural(t.setup, 'setting') + ' to fill in before you go live', 'system'],
      ] as [number, string, string][]
    ).filter(([n]) => n > 0),
    people = (
      <>
        <Tile label="Customers" value={short(d.total)} note={`${num(d.joined.n)} new in this period`} />
        <Tile label="Paying for a plan" value={short(d.paying)} note={`of ${num(d.total - (d.plans[0]?.n || 0))} on a plan`} />
        <Tile
          label="Active in this period"
          value={short(d.active)}
          note={d.total ? Math.round((100 * d.active) / d.total) + '% of customers' : ''}
        />
        <Tile label="Credits used" value={short(d.used.n)} now={d.used.n} was={d.used.was} than={than} />
      </>
    );
  return (
    <>
      {top}
      <div className={old ? 'body old' : 'body'} aria-busy={old}>
        <div className="flt">
          <Picks label="Period" options={DAYS} value={f.days} pick={(days) => set({ days })} />
        </div>
        <div className="tiles">
          {d.money.map((m: Row) => (
            <Tile
              key={m.currency}
              hero={d.money.length === 1}
              label={`Revenue${d.money.length > 1 ? ' in ' + m.currency : ''}, last ${span}`}
              value={cash(m.n, m.currency)}
              now={m.n}
              was={m.was}
              than={than}
            />
          ))}
          {d.money.length === 1 && people}
        </div>
        {d.money.length > 1 && <div className="tiles">{people}</div>}
        {todo.length > 0 && (
          <Card title="Needs you">
            <ul className="todo">
              {todo.map(([n, text, to]) => (
                <li key={text}>
                  <button type="button" className="hv" onClick={() => go(to)}>
                    {text}
                    <span aria-hidden="true">›</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {d.money.map((m: Row) => (
          <Columns
            key={m.currency}
            title={d.money.length > 1 ? 'Revenue in ' + m.currency : 'Revenue'}
            unit={d.unit}
            data={m.chart}
            show={(n) => cash(n, m.currency)}
            none={`Nobody paid${d.money.length > 1 ? ' in ' + m.currency : ''} in the last ${span}.`}
          />
        ))}
        <div className="pair">
          <Columns title="New customers" unit={d.unit} data={d.charts.joined} none={`Nobody signed up in the last ${span}.`} />
          <Columns title="Credits used" unit={d.unit} data={d.charts.used} none={`No credits were used in the last ${span}.`} />
        </div>
        <Card
          title="Newest customers"
          side={
            <button type="button" className="b s" onClick={() => go('customers')}>
              All customers
            </button>
          }
        >
          {d.fresh.length ? <CustomerRows rows={d.fresh} /> : <p className="quiet">Nobody has signed up yet.</p>}
        </Card>
        <div className="pair">
          <Card
            title="Latest payments"
            side={
              <button type="button" className="b s" onClick={() => go('payments')}>
                All payments
              </button>
            }
          >
            {d.payments.length ? (
              <ul className="lines">
                {d.payments.map((p: any) => (
                  <li key={p.ref}>
                    <span>
                      {p.gone ? (
                        p.name
                      ) : (
                        <button type="button" className="nm" onClick={() => go('customers/' + p.ws)}>
                          {p.name}
                        </button>
                      )}
                      <small>
                        {p.what}, {date(p.at)}
                      </small>
                    </span>
                    <b>{cash(p.amount, p.currency)}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="quiet">No payments yet. They appear here as soon as someone pays.</p>
            )}
          </Card>
          <Card title="Customers by plan">
            <Bars rows={d.plans} />
          </Card>
        </div>
      </div>
    </>
  );
}
