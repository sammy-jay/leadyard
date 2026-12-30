import React from 'react';
import { Empty } from './Empty';
import type { LeadsVM } from '../models/leads';

export function Leads({ vm }: { vm: LeadsVM }) {
  return (
    <>
      <section className="band">
        <div>
          <h1>My leads</h1>
          <p className="dt">
            Everyone you saved, in one place. Sort them into lists, see what happened, and decide who hears from you next.
          </p>
        </div>
      </section>
      <div className="row" style={{ flexGrow: 1, display: 'flex', minWidth: 0 }}>
        <aside
          hidden={vm.lNew}
          className="lst lists"
          aria-label="Lists"
          style={{
            width: '226px',
            flex: 'none',
            boxSizing: 'border-box',
            borderRight: '1px solid #DCE0E7',
            padding: '14px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
            background: '#FBFAFD',
          }}
        >
          <strong style={{ fontWeight: 600, padding: '2px 10px 4px' }}>Lists you made</strong>
          {vm.lists.map((x, i0) => (
            <button
              key={i0}
              type="button"
              className="l"
              onClick={x.go}
              aria-pressed={x.on}
              style={{
                fontWeight: x.w,
                background: x.bg,
                borderRadius: '9px',
                padding: '7px 10px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <span
                aria-hidden="true"
                style={{ width: '11px', height: '11px', borderRadius: '4px', background: x.dot, flex: 'none' }}
              />
              <span style={{ flexGrow: 1 }}>{x.name}</span>
              <span style={{ color: '#5A6272', fontWeight: 400 }}>{x.n}</span>
            </button>
          ))}
          <strong style={{ fontWeight: 600, padding: '16px 10px 0' }}>Lists that fill themselves</strong>
          <span style={{ fontSize: '13px', color: '#5A6272', padding: '0 10px 4px' }}>
            Leads move in and out as things change.
          </span>
          {vm.smart.map((x, i0) => (
            <button
              key={i0}
              type="button"
              className="l"
              onClick={x.go}
              aria-pressed={x.on}
              style={{
                fontWeight: x.w,
                background: x.bg,
                borderRadius: '9px',
                padding: '7px 10px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <span
                aria-hidden="true"
                style={{ width: '11px', height: '11px', borderRadius: '4px', background: x.dot, flex: 'none' }}
              />
              <span style={{ flexGrow: 1 }}>{x.name}</span>
              <span style={{ color: '#5A6272', fontWeight: 400 }}>{x.n}</span>
            </button>
          ))}
        </aside>
        <section aria-label="Saved leads" style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <div
            className={vm.lAny ? 'bar picked' : 'bar lbar'}
            style={{
              padding: '9px 14px',
              minHeight: '54px',
              boxSizing: 'border-box',
              display: vm.lNew ? 'none' : 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '8px',
              background: vm.lBar,
            }}
          >
            <strong style={{ fontWeight: 600 }}>{vm.lCount}</strong>
            <span style={{ color: '#5A6272', marginRight: 'auto' }}>{vm.lWhy}</span>
            {vm.lNone && (
              <>
                <input
                  className="i"
                  type="search"
                  aria-label="Search saved leads"
                  value={vm.lq}
                  onChange={vm.setLq}
                  placeholder="Search"
                  style={{ width: '160px' }}
                />
                <select
                  className="i"
                  aria-label="Filter by status"
                  value={vm.stf}
                  onChange={vm.setStf}
                  style={{ width: '140px' }}
                >
                  <option value="">Any status</option>
                  <option value="New">New</option>
                  <option value="Contacted">Contacted</option>
                  <option value="Replied">Replied</option>
                  <option value="Meeting">Meeting</option>
                  <option value="Customer">Customer</option>
                  <option value="Not interested">Not interested</option>
                </select>
                <button type="button" className="b dt" aria-pressed={vm.lBoard} onClick={vm.flipBoard}>
                  {vm.boardText}
                </button>
                <button type="button" className="b p dt" onClick={vm.goFind}>
                  Find more
                </button>
              </>
            )}
            {vm.lAny && (
              <>
                <span>Send to</span>
                {vm.lAutos.map((a, i0) => (
                  <button key={i0} type="button" className="b" onClick={a.add}>
                    {a.name}
                  </button>
                ))}
                <button type="button" className="b" onClick={vm.lRemove}>
                  Remove
                </button>
              </>
            )}
          </div>
          {vm.lTable && !vm.lEmpty && (
            <div style={{ overflowX: 'auto' }}>
              <table className="t rows" style={{ minWidth: '700px' }}>
                <thead>
                  <tr>
                    <th scope="col" className="ck" style={{ width: '18px' }}>
                      <input
                        type="checkbox"
                        className="k"
                        aria-label="Pick everyone in this list"
                        checked={vm.lAll}
                        onChange={vm.lFlipAll}
                      />
                    </th>
                    <th scope="col">Lead</th>
                    <th scope="col">Fit</th>
                    <th scope="col" className="mx">
                      Status
                    </th>
                    <th scope="col" className="mx">
                      Next step
                    </th>
                    {vm.noLead && (
                      <th scope="col" className="mx">
                        Automation
                      </th>
                    )}
                    <th scope="col" className="mx">
                      Last activity
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {vm.lRows.map((r, i0) => (
                    <tr key={i0} style={{ background: r.bg }}>
                      <td className="ck" style={{ background: r.bg }}>
                        <input type="checkbox" className="k" aria-label={r.aria} checked={r.on} onChange={r.flip} />
                      </td>
                      <td className="m1" style={{ background: r.bg }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span
                            aria-hidden="true"
                            className="av"
                            style={{ background: r.abg, color: '#1B1726', borderRadius: r.rad }}
                          >
                            {r.ini}
                          </span>
                          <div>
                            <button
                              type="button"
                              className="l nm"
                              onClick={r.open}
                              style={{ fontWeight: 600, minHeight: 0, padding: 0 }}
                            >
                              {r.name}
                            </button>
                            <div style={{ fontSize: '13px', color: '#5A6272' }}>{r.sub}</div>
                          </div>
                        </div>
                      </td>
                      <td className="m2" style={{ background: r.bg }}>
                        <span className="sc" style={{ background: r.sbg, color: r.sink }}>
                          {r.n}
                        </span>
                      </td>
                      <td className="ml" style={{ background: r.bg }}>
                        <select
                          aria-label={r.saria}
                          value={r.status}
                          onChange={r.setStatus}
                          style={{
                            font: 'inherit',
                            fontWeight: 500,
                            fontSize: '13px',
                            color: r.ink,
                            background: r.tint,
                            border: 0,
                            borderRadius: '6px',
                            minHeight: '30px',
                            padding: '4px 6px',
                          }}
                        >
                          <option value="New">New</option>
                          <option value="Contacted">Contacted</option>
                          <option value="Replied">Replied</option>
                          <option value="Meeting">Meeting</option>
                          <option value="Customer">Customer</option>
                          <option value="Not interested">Not interested</option>
                        </select>
                      </td>
                      <td className="gy" style={{ background: r.bg }}>
                        {r.next}
                      </td>
                      {vm.noLead && (
                        <td className="mx" style={{ background: r.bg }}>
                          {r.auto}
                        </td>
                      )}
                      <td className="mx" style={{ background: r.bg, color: '#5A6272', whiteSpace: 'nowrap' }}>
                        {r.last}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {vm.lBoard && (
            <div style={{ overflowX: 'auto', flexGrow: 1, background: '#F7F7FA', padding: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: '10px', minWidth: '1120px' }}>
                {vm.board.map((g, i0) => (
                  <section
                    key={i0}
                    aria-label={g.name}
                    onDragOver={g.over}
                    onDrop={g.drop}
                    style={{
                      background: g.bg,
                      borderRadius: '14px',
                      padding: '10px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      minHeight: '300px',
                    }}
                  >
                    <strong style={{ fontWeight: 600, color: g.ink, padding: '2px 4px' }}>
                      {g.name} {g.n}
                    </strong>
                    {g.items.map((d, i1) => (
                      <article
                        key={i1}
                        draggable="true"
                        className="tap"
                        onDragStart={d.drag}
                        style={{
                          background: '#FFFFFF',
                          borderRadius: '10px',
                          padding: '10px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '9px',
                          cursor: 'grab',
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="av"
                          style={{ background: d.abg, color: '#1B1726', borderRadius: d.rad }}
                        >
                          {d.ini}
                        </span>
                        <button type="button" className="l" onClick={d.open} style={{ padding: 0, minHeight: 0, minWidth: 0 }}>
                          <span style={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>{d.name}</span>
                          <span style={{ display: 'block', fontSize: '13px', color: '#5A6272' }}>
                            {'Fit '}
                            {d.n}
                          </span>
                        </button>
                      </article>
                    ))}
                  </section>
                ))}
              </div>
            </div>
          )}
          {vm.lEmpty && <Empty {...vm.lEmpty} />}
        </section>
        {vm.hasLead && (
          <aside
            className="ins sheet"
            aria-label="Lead"
            style={{
              width: '320px',
              flex: 'none',
              boxSizing: 'border-box',
              borderLeft: '1px solid #DCE0E7',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <span
                aria-hidden="true"
                className="av"
                style={{ background: vm.ld.abg, color: '#1B1726', borderRadius: vm.ld.rad }}
              >
                {vm.ld.ini}
              </span>
              <div style={{ flex: '1 1 0', minWidth: 0 }}>
                <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, lineHeight: '1.25' }}>{vm.ld.name}</h2>
                <div style={{ color: '#5A6272' }}>{vm.ld.sub}</div>
              </div>
              <button type="button" className="b" aria-label="Close" onClick={vm.ld.close} style={{ padding: '4px 11px' }}>
                ×
              </button>
            </div>
            <section
              style={{
                background: '#EFE9FF',
                borderRadius: '12px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '9px',
                alignItems: 'flex-start',
              }}
            >
              <strong style={{ fontWeight: 600 }}>Do this next</strong>
              <span>{vm.ld.tip}</span>
              <button type="button" className="b p" onClick={vm.ld.act}>
                {vm.ld.btn}
              </button>
            </section>
            <div>
              <strong style={{ fontWeight: 600 }}>What happened</strong>
              <ol style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>
                {vm.ld.line.map((e, i0) => (
                  <li key={i0} style={{ display: 'flex', gap: '12px', paddingBottom: '12px' }}>
                    <span
                      aria-hidden="true"
                      style={{
                        width: '12px',
                        height: '12px',
                        marginTop: '4px',
                        borderRadius: '50%',
                        background: e.c,
                        flex: 'none',
                      }}
                    />
                    <span>
                      {e.t}
                      <span style={{ display: 'block', fontSize: '13px', color: '#5A6272' }}>{e.d}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: 600 }}>
              Your notes
              <textarea
                className="i"
                rows={4}
                value={vm.ld.note}
                onChange={vm.ld.setNote}
                placeholder="Only your team sees this"
                style={{ fontWeight: 400, resize: 'vertical' }}
              />
            </label>
            <button type="button" className="b" onClick={vm.ld.full}>
              Open full details
            </button>
          </aside>
        )}
      </div>
    </>
  );
}
