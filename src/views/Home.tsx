import React from 'react';
import type { HomeVM } from '../models/home';

export function Home({ vm }: { vm: HomeVM }) {
  return (
    <>
      <section className="band">
        <div>
          <h1>Home</h1>
          <p>{vm.hLine}</p>
        </div>
      </section>
      <div
        style={{
          background: '#F7F7FA',
          flexGrow: 1,
          padding: '20px 24px 28px',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px',
        }}
      >
        <section aria-label="Summary" className="flow">
          {vm.flow.map((x, i0) => (
            <button key={i0} type="button" className="c kpi" onClick={x.go} style={{ background: x.bg }}>
              <span>{x.name}</span>
              <strong>{x.n}</strong>
              <small>{x.text}</small>
            </button>
          ))}
        </section>
        {vm.hasTodo && (
          <section className="c">
            <h2 className="ch">Getting started</h2>
            {vm.todo.map((d, i0) => (
              <div
                key={i0}
                className={d.mark ? 'tdo done' : 'tdo'}
                style={{
                  padding: '9px 20px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '12px',
                  borderTop: '1px solid #E4E7ED',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: '20px',
                    height: '20px',
                    boxSizing: 'border-box',
                    borderRadius: '10px',
                    border: `2px solid ${d.ring}`,
                    background: d.fill,
                    color: '#fff',
                    fontSize: '12px',
                    lineHeight: '16px',
                    textAlign: 'center',
                  }}
                >
                  {d.mark}
                </span>
                <span style={{ flexGrow: 1, fontWeight: 500 }}>{d.name}</span>
                <button type="button" className="b" onClick={d.go}>
                  {d.btn}
                </button>
              </div>
            ))}
          </section>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px', alignItems: 'stretch' }}>
          {vm.hasRec && (
            <section className="c" style={{ flex: '3 1 480px', minWidth: 0 }}>
              <h2 className="ch">Do next</h2>
              {vm.rec.map((r, i0) => (
                <div
                  key={i0}
                  style={{
                    padding: '12px 20px',
                    borderTop: '1px solid #E4E7ED',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                  }}
                >
                  <span
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '9px',
                      background: '#EFEDF6',
                      color: '#1B1726',
                      display: 'grid',
                      placeItems: 'center',
                      flex: 'none',
                    }}
                  >
                    <svg
                      aria-hidden="true"
                      width={18}
                      height={18}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d={r.icon} />
                    </svg>
                  </span>
                  <div style={{ flex: '1 1 0', minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>{r.name}</div>
                    <div style={{ color: '#5A6272' }}>{r.text}</div>
                  </div>
                  <button type="button" className="b" onClick={r.go}>
                    {r.btn}
                  </button>
                </div>
              ))}
            </section>
          )}
          <div style={{ flex: '2 1 340px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <section className="c goal">
              <div className="gt">
                <h2>Meetings this month</h2>
                <strong>
                  {vm.goalN} <span>of {vm.goal}</span>
                </strong>
              </div>
              <span className="meter" role="img" aria-label={vm.goalAria}>
                <i style={{ width: vm.goalW }} />
              </span>
              <div className="gt">
                <small>{vm.goalText}</small>
                <span className="wr">
                  <button type="button" className="b s" aria-label="Lower the goal" onClick={vm.goalDn}>
                    −
                  </button>
                  <button type="button" className="b s" aria-label="Raise the goal" onClick={vm.goalUp}>
                    +
                  </button>
                </span>
              </div>
            </section>
            <section className="c" style={{ flexGrow: 1 }}>
              <div style={{ padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Automations</h2>
                <button type="button" className="b p" onClick={vm.newAuto}>
                  New
                </button>
              </div>
              {vm.hAutos.map((x, i0) => (
                <button
                  key={i0}
                  type="button"
                  className="l hv"
                  onClick={x.open}
                  style={{
                    width: '100%',
                    padding: '9px 20px',
                    borderTop: '1px solid #E4E7ED',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <span style={{ fontWeight: 500 }}>{x.name}</span>
                  <span style={{ color: x.tone, fontWeight: 500, whiteSpace: 'nowrap' }}>{x.state}</span>
                </button>
              ))}
              {vm.noAutos && (
                <p style={{ margin: 0, padding: '6px 20px 20px', color: '#5A6272' }}>
                  Nothing running yet. Describe what you want and the assistant builds it.
                </p>
              )}
            </section>
          </div>
        </div>
        {vm.hAny && (
          <section className="c" style={{ overflowX: 'auto' }}>
            <h2 className="ch">Latest activity</h2>
            <table className="t rows bare" style={{ minWidth: '640px' }}>
              <thead>
                <tr>
                  <th scope="col">Lead</th>
                  <th scope="col">What happened</th>
                  <th scope="col">Done by</th>
                  <th scope="col">When</th>
                </tr>
              </thead>
              <tbody>
                {vm.hAct.map((x, i0) => (
                  <tr key={i0}>
                    <td className="m1">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 600 }}>
                        <span
                          aria-hidden="true"
                          className="av"
                          style={{ background: x.abg, color: '#1B1726', borderRadius: x.rad }}
                        >
                          {x.ini}
                        </span>
                        {x.name}
                      </div>
                    </td>
                    <td className="in">{x.what}</td>
                    <td className="mx">{x.auto}</td>
                    <td className="m2" style={{ color: '#5A6272' }}>
                      {x.last}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </>
  );
}
