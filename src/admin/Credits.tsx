'use client';
import React from 'react';
import { agoIn } from '../format';
import { Band, Bars, Card, Columns, CustomerLink, DAYS, Hold, KIND, Picks, Tile, short, useFilters, useLoad } from './parts';
import { num } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';

export function Credits() {
  const { f, set, query } = useFilters({ days: '30' }),
    { data: d, error, old, load } = useLoad('/credits' + query),
    span = DAYS.find(([k]) => k === f.days)?.[1] || '30 days';
  return (
    <>
      <Band title="Credits">What everyone has and uses, and how many AI tokens that costs you.</Band>
      <div className="body">
        <div className="flt">
          <Picks label="Period" options={DAYS} value={f.days} pick={(days) => set({ days })} />
        </div>
        {!d ? (
          <Hold error={error} again={load} />
        ) : (
          <div className={old ? 'stack old' : 'stack'} aria-busy={old}>
            <div className="tiles">
              <Tile label="Credits used" value={short(d.used.n)} now={d.used.n} was={d.used.was} than={`in the ${span} before`} />
              <Tile label="Sold" value={short(d.sold)} note="Packs and plans that were paid" />
              <Tile label="Added by admins" value={short(d.given)} />
              <Tile label="Still with customers" value={short(d.balance)} note="Right now, all together" />
              <Tile
                label="AI tokens"
                value={short(d.ai.tin + d.ai.tout)}
                note={d.ai.on ? `${short(d.ai.tin)} read, ${short(d.ai.tout)} written` : 'AI is switched off on this server'}
              />
            </div>
            <div className="pair">
              <Columns title="Credits used" unit={d.unit} data={d.chart} none={`No credits were used in the last ${span}.`} />
              <Card title="What they were used for">
                {d.byKind.length ? (
                  <Bars rows={d.byKind.map((k: Row) => ({ name: KIND[k.kind] || k.kind, n: k.n }))} />
                ) : (
                  <p className="quiet">Nothing in the last {span}.</p>
                )}
              </Card>
            </div>
            <Card title={'Who used the most, last ' + span}>
              {d.top.length ? (
                <table className="t rows bare roomy">
                  <thead>
                    <tr>
                      <th scope="col">Customer</th>
                      <th scope="col">Plan</th>
                      <th scope="col" className="r">
                        Credits used
                      </th>
                      <th scope="col" className="r">
                        Credits left
                      </th>
                      <th scope="col" className="r">
                        AI tokens read
                      </th>
                      <th scope="col" className="r">
                        AI tokens written
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.top.map((x: Row) => (
                      <tr key={x.id} className="hv">
                        <td className="m1">
                          <CustomerLink ws={x.id} name={x.name} />
                        </td>
                        <td className="m2 gy">{x.planName}</td>
                        <td className="r" data-l="Used">
                          {num(x.n)}
                        </td>
                        <td className="r" data-l="Left">
                          {num(x.credits)}
                        </td>
                        <td className="r" data-l="AI read">
                          {num(x.tin)}
                        </td>
                        <td className="r" data-l="AI written">
                          {num(x.tout)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="quiet">Nobody used credits in the last {span}.</p>
              )}
            </Card>
            <div className="pair">
              <Card title="Almost out of credits">
                {d.low.length ? (
                  <ul className="lines">
                    {d.low.map((x: Row) => (
                      <li key={x.id}>
                        <span>
                          <CustomerLink ws={x.id} name={x.name} />
                          <small>{x.planName}</small>
                        </span>
                        <b>{num(x.credits)} left</b>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="quiet">Everyone has 50 credits or more.</p>
                )}
              </Card>
              <Card title="Latest uses">
                {d.uses.length ? (
                  <ul className="lines">
                    {d.uses.map((u: Row, i: number) => (
                      <li key={i}>
                        <span>
                          <CustomerLink ws={u.ws} name={u.name} />
                          <small>
                            {KIND[u.kind] || u.kind}, {agoIn(u.at)}
                          </small>
                        </span>
                        <b>-{num(u.n)}</b>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="quiet">Nobody has used a credit yet.</p>
                )}
              </Card>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
