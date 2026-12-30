import React from 'react';
import { Empty } from './Empty';
import type { ReportsVM } from '../models/reports';

export function Reports({ vm }: { vm: ReportsVM }) {
  return (
    <>
      <section className="band">
        <div>
          <h1>Reports</h1>
          <p>What is working, what is not, and what to change next.</p>
        </div>
      </section>
      <div style={{ background: '#F7F7FA', flexGrow: 1, padding: '20px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        {vm.quiet && (
          <section className="c">
            <Empty {...vm.start} />
          </section>
        )}
        {!vm.quiet && (
          <>
            <div className="nums" style={{ display: 'flex', flexWrap: 'wrap', gap: '14px 40px', alignItems: 'flex-end' }}>
              {vm.kp.map((x, i0) => (
                <div key={i0}>
                  <div className="big">{x.n}</div>
                  <span style={{ color: '#5A6272' }}>{x.k}</span>
                </div>
              ))}
              <div className="wr" style={{ marginLeft: 'auto' }}>
                {vm.pers.map((c, i0) => (
                  <button
                    key={i0}
                    type="button"
                    className="b"
                    aria-pressed={c.on}
                    onClick={c.pick}
                    style={{ borderColor: c.line, background: c.bg, color: c.ink }}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px' }}>
              <section
                className="c"
                style={{
                  flex: '3 1 440px',
                  minWidth: 0,
                  padding: '18px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                  <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Week by week</h2>
                  <span className="rd" aria-live="polite" style={{ color: '#5A6272', marginRight: 'auto' }}>
                    {vm.readout}
                  </span>
                  {vm.mets.map((c, i0) => (
                    <button
                      key={i0}
                      type="button"
                      className="b"
                      aria-pressed={c.on}
                      onClick={c.pick}
                      style={{ borderColor: c.line, background: c.bg, color: c.ink }}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end', height: '170px', borderBottom: '1px solid #8B94A5' }}>
                  {vm.bars.map((b, i0) => (
                    <button
                      key={i0}
                      type="button"
                      aria-label={b.label}
                      onMouseEnter={b.show}
                      onFocus={b.show}
                      onMouseLeave={b.off}
                      onBlur={b.off}
                      onClick={b.show}
                      style={{
                        flex: '1 1 0',
                        minWidth: 0,
                        height: '170px',
                        border: 0,
                        background: 'transparent',
                        padding: '0 6px',
                        display: 'flex',
                        alignItems: 'flex-end',
                        justifyContent: 'center',
                      }}
                    >
                      <span
                        className="gr"
                        style={{
                          display: 'block',
                          width: '100%',
                          maxWidth: '34px',
                          height: b.h,
                          background: b.c,
                          borderRadius: '4px 4px 0 0',
                        }}
                      />
                    </button>
                  ))}
                </div>
                <div className="wks" style={{ display: 'flex', fontSize: '12px', color: '#5A6272', marginTop: '-6px' }}>
                  {vm.bars.map((b, i0) => (
                    <span key={i0} style={{ flex: '1 1 0', textAlign: 'center' }}>
                      {b.wk}
                    </span>
                  ))}
                </div>
              </section>
              <section
                className="c"
                style={{
                  flex: '2 1 330px',
                  minWidth: 0,
                  padding: '18px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                }}
              >
                <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>
                  {'When people reply '}
                  <span style={{ fontWeight: 400, color: '#5A6272', fontSize: '14px' }}>Last 8 weeks</span>
                </h2>
                <table
                  style={{
                    borderCollapse: 'separate',
                    borderSpacing: '2px',
                    width: '100%',
                    fontSize: '13px',
                    textAlign: 'center',
                  }}
                >
                  <thead>
                    <tr>
                      <th scope="col" style={{ width: '40px' }}>
                        <br />
                      </th>
                      {vm.slots.map((x, i0) => (
                        <th key={i0} scope="col" style={{ fontWeight: 400, color: '#5A6272' }}>
                          {x}:00
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {vm.heat.map((r, i0) => (
                      <tr key={i0}>
                        <th scope="row" style={{ fontWeight: 400, color: '#5A6272', textAlign: 'left' }}>
                          {r.d}
                        </th>
                        {r.cells.map((x, i1) => (
                          <td
                            key={i1}
                            style={{
                              background: x.bg,
                              color: x.ink,
                              height: '32px',
                              borderRadius: '4px',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {x.x}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px' }}>
              <section className="c" style={{ flex: '3 1 440px', minWidth: 0, overflowX: 'auto' }}>
                <h2 className="ch">By channel</h2>
                <table className="t fit" style={{ minWidth: '560px' }}>
                  <thead>
                    <tr>
                      <th scope="col">Channel</th>
                      <th scope="col" className="r">
                        Sent
                      </th>
                      <th scope="col" className="r">
                        Replies
                      </th>
                      <th scope="col" style={{ width: '34%' }}>
                        Reply rate
                      </th>
                      <th scope="col" className="r">
                        Meetings
                      </th>
                      <th scope="col" className="r">
                        Credits
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {vm.chs.map((r, i0) => (
                      <tr key={i0}>
                        <td style={{ fontWeight: 600 }}>{r.n}</td>
                        <td className="r">{r.a}</td>
                        <td className="r">{r.b}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span style={{ width: '36px' }}>{r.r}</span>
                            <span
                              aria-hidden="true"
                              className="dt"
                              style={{ flexGrow: 1, background: '#EDF0F5', borderRadius: '0 4px 4px 0' }}
                            >
                              <span
                                style={{
                                  display: 'block',
                                  height: '10px',
                                  width: r.w,
                                  background: '#DD4F27',
                                  borderRadius: '0 4px 4px 0',
                                }}
                              />
                            </span>
                          </div>
                        </td>
                        <td className="r">{r.c}</td>
                        <td className="r">{r.d}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <section className="c" style={{ flex: '2 1 330px', minWidth: 0 }}>
                <h2 className="ch">What to do about it</h2>
                {!vm.learn.length && (
                  <p style={{ margin: 0, padding: '0 20px 20px', color: '#5A6272' }}>
                    Suggestions appear once enough messages are out to tell what works, about 20 on a channel.
                  </p>
                )}
                {vm.learn.map((x, i0) => (
                  <div
                    key={i0}
                    style={{
                      borderTop: '1px solid #E4E7ED',
                      padding: '12px 20px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      alignItems: 'flex-start',
                    }}
                  >
                    <span style={{ fontWeight: 500 }}>{x.t}</span>
                    <button type="button" className="b" onClick={x.go}>
                      {x.b}
                    </button>
                  </div>
                ))}
              </section>
            </div>
          </>
        )}
      </div>
    </>
  );
}
