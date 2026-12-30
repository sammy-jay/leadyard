'use client';
import React from 'react';
import { Band, Card, CustomerLink, Face, Hold, Pager, Search, Select, date, useFilters, useLoad } from './parts';
import { seenText, useUserActions } from './shared';
import { UserPills } from './Customer';
import type { Row } from '../../shared/leads.ts';

export function Users() {
  const { f, set, query } = useFilters({ q: '', state: '', sort: 'new', page: '0' }),
    { data: d, error, old, load } = useLoad('/people' + query),
    open = useUserActions(load);
  return (
    <>
      <Band title="Users">Everyone with a login. Help someone who cannot get in, or keep someone out.</Band>
      <div className="body">
        <div className="flt">
          <Search label="Name or email" value={f.q} set={(q) => set({ q })} />
          <Select
            label="Show"
            options={[
              ['', 'All users'],
              ['new', 'Email not confirmed'],
              ['two', 'With two-step sign-in'],
              ['blocked', 'Blocked'],
            ]}
            value={f.state}
            pick={(state) => set({ state })}
          />
          <Select
            label="Order"
            options={[
              ['new', 'Newest first'],
              ['seen', 'Last seen first'],
            ]}
            value={f.sort}
            pick={(sort) => set({ sort })}
          />
        </div>
        {!d ? (
          <Hold error={error} again={load} />
        ) : (
          <div className={old ? 'old' : ''} aria-busy={old}>
            <Card>
              {d.rows.length ? (
                <table className="t rows bare roomy">
                  <thead>
                    <tr>
                      <th scope="col">User</th>
                      <th scope="col">Works at</th>
                      <th scope="col">Sign-in</th>
                      <th scope="col">Last seen</th>
                      <th scope="col">Joined</th>
                      <th scope="col">
                        <span className="vh">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.rows.map((u: Row) => (
                      <tr key={u.id}>
                        <td className="m1">
                          <span className="duo">
                            <Face name={u.name || u.email} />
                            <span>
                              <strong className="b6">{u.name || u.email}</strong>
                              <small>{u.email}</small>
                            </span>
                          </span>
                        </td>
                        <td className="mw">
                          {u.teams.map((t: Row, i: number) => (
                            <React.Fragment key={t.ws}>
                              {i > 0 && ', '}
                              <CustomerLink ws={t.ws} name={t.name} /> <span className="td">{t.role}</span>
                            </React.Fragment>
                          ))}
                          {!u.teams.length && <span className="none">No team</span>}
                        </td>
                        <td>
                          <UserPills u={u} />
                        </td>
                        <td className="gy nw" data-l="Last seen:">
                          {seenText(u.seen)}
                        </td>
                        <td className="mx nw">{date(u.created)}</td>
                        <td className="r m2">
                          <button type="button" className="b s" onClick={() => open(u)} aria-label={'Manage ' + u.email}>
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="empty">
                  <h2>Nobody fits this</h2>
                  <p>Try another word, or show all users.</p>
                  <button type="button" className="b" onClick={() => set({ q: '', state: '' })}>
                    Show all users
                  </button>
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
