'use client';
import React from 'react';
import { Band, Card, Hold, Pager, Search, Select, Tile, cash, useFilters, useLoad } from './parts';
import { PaymentRows } from './shared';
import { useDownload } from './Customers';
import { plural } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';

export function Payments() {
  const { f, set, query } = useFilters({ days: '', q: '', state: '', page: '0' }),
    { data: d, error, old, load } = useLoad('/payments' + query),
    download = useDownload(),
    filtered = !!(f.q || f.state || f.days);
  return (
    <>
      <Band title="Payments">Everyone who bought credits or a plan, and what came of it.</Band>
      <div className="body">
        <div className="flt">
          <Select
            label="Period"
            options={[
              ['', 'All time'],
              ['7', 'Last 7 days'],
              ['30', 'Last 30 days'],
              ['90', 'Last 3 months'],
              ['365', 'Last 12 months'],
            ]}
            value={f.days}
            pick={(days) => set({ days })}
          />
          <Select
            label="Status"
            options={[
              ['', 'Every status'],
              ['paid', 'Paid'],
              ['pending', 'Waiting'],
              ['left', 'Not finished'],
              ['failed', 'Failed'],
              ['refunded', 'Refunded'],
            ]}
            value={f.state}
            pick={(state) => set({ state })}
          />
          <Search label="Customer or reference" value={f.q} set={(q) => set({ q })} />
          <button type="button" className="b end" onClick={() => void download('/payments.csv' + query, 'payments.csv')}>
            Download list
          </button>
        </div>
        {!d ? (
          <Hold error={error} again={load} />
        ) : (
          <div className={old ? 'stack old' : 'stack'} aria-busy={old}>
            {d.open.some((x: Row) => !x.by) && (
              <p className="warn" role="note">
                Customers cannot pay online in{' '}
                {d.open
                  .filter((x: Row) => !x.by)
                  .map((x: Row) => x.name)
                  .join(' or ')}{' '}
                yet. The System page shows which key is missing. Until then, open a customer to add credits or a plan that they
                paid for another way.
              </p>
            )}
            {d.sums.length > 0 && (
              <div className="tiles">
                {d.sums.map((s: Row) => (
                  <Tile
                    key={s.currency}
                    label={'Received in ' + s.currency}
                    value={cash(s.n, s.currency)}
                    note={plural(s.many, 'payment')}
                  />
                ))}
              </div>
            )}
            <Card>
              {d.rows.length ? (
                <PaymentRows rows={d.rows} reload={load} />
              ) : (
                <div className="empty">
                  <h2>{filtered ? 'No payment fits this' : 'No payments yet'}</h2>
                  <p>
                    {filtered ? 'Try another period or status.' : 'The first one appears here as soon as someone buys something.'}
                  </p>
                  {filtered && (
                    <button type="button" className="b" onClick={() => set({ q: '', state: '', days: '' })}>
                      Show all payments
                    </button>
                  )}
                </div>
              )}
              <Pager page={Number(f.page) || 0} size={d.size} total={d.total} go={(p) => set({ page: String(p) })} />
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
