'use client';
import React from 'react';
import { api, saveFile } from '../api';
import { Band, Card, Hold, Pager, Search, Select, useDesk, useFilters, useLoad } from './parts';
import { CustomerRows } from './shared';

export const STATES: [string, string][] = [
  ['', 'All customers'],
  ['paying', 'Paying for a plan'],
  ['gift', 'On a plan as a gift'],
  ['free', 'On Free'],
  ['late', 'Plan not renewed'],
  ['new', 'Email not confirmed'],
  ['paused', 'Paused'],
];
const SORTS: [string, string][] = [
  ['new', 'Newest first'],
  ['seen', 'Last seen first'],
  ['used', 'Most credits used'],
  ['paid', 'Paid the most'],
  ['credits', 'Most credits left'],
];
export function useDownload() {
  const { say } = useDesk();
  return async (path: string, name: string) => {
    try {
      saveFile(await api<Blob>('GET', '/admin' + path), name);
    } catch (e) {
      say((e as Error).message);
    }
  };
}
export function Customers() {
  const { f, set, query } = useFilters({ q: '', state: '', sort: 'new', page: '0' }),
    { data: d, error, old, load } = useLoad('/customers' + query),
    download = useDownload(),
    filtered = !!(f.q || f.state);
  return (
    <>
      <Band title="Customers">Every business that uses Leadyard. Open one to change its credits, plan or access.</Band>
      <div className="body">
        <div className="flt">
          <Search label="Name or email" value={f.q} set={(q) => set({ q })} />
          <Select label="Show" options={STATES} value={f.state} pick={(state) => set({ state })} />
          <Select label="Order" options={SORTS} value={f.sort} pick={(sort) => set({ sort })} />
          <button type="button" className="b end" onClick={() => void download('/customers.csv' + query, 'customers.csv')}>
            Download list
          </button>
        </div>
        {!d ? (
          <Hold error={error} again={load} />
        ) : (
          <div className={old ? 'old' : ''} aria-busy={old}>
            <Card>
              {d.rows.length ? (
                <CustomerRows rows={d.rows} />
              ) : (
                <div className="empty">
                  <h2>{filtered ? 'Nobody fits this' : 'No customers yet'}</h2>
                  <p>{filtered ? 'Try another word, or show all customers.' : 'Everyone who signs up appears here.'}</p>
                  {filtered && (
                    <button type="button" className="b" onClick={() => set({ q: '', state: '' })}>
                      Show all customers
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
