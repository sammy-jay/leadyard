import React from 'react';
import { Empty } from './Empty';
import type { SignalsVM } from '../models/signals';

export function Signals({ vm }: { vm: SignalsVM }) {
  return (
    <>
      <section className="band">
        <div>
          <h1>Ready to buy</h1>
          <p>Leads where something just changed, which makes today a good day to write.</p>
        </div>
      </section>
      <div className="page side2">
        <section className="c">
          {!vm.quiet && (
            <div className="best">
              <span className="lbl">Write to this one first</span>
              <div className="who">
                <span aria-hidden="true" className="av" style={{ background: vm.fx.abg, borderRadius: vm.fx.rad }}>
                  {vm.fx.ini}
                </span>
                <div>
                  <strong>{vm.fx.name}</strong>
                  <small>{vm.fx.sub}</small>
                </div>
                <span className="sc" title="Fit">
                  {vm.fx.n}
                </span>
              </div>
              <p>
                <strong>{vm.fx.text}.</strong> {vm.fx.why}.
              </p>
              <p className="say">You could open with: “{vm.fx.say}”</p>
              <div className="wr">
                <button type="button" className="b p" onClick={vm.fx.write}>
                  Write to them
                </button>
                <button type="button" className="b" onClick={vm.fx.save} disabled={vm.fx.dis}>
                  {vm.fx.sv}
                </button>
                <button type="button" className="b" onClick={vm.fx.watch}>
                  {vm.fx.wt}
                </button>
              </div>
            </div>
          )}
          {vm.quiet && <Empty {...vm.waiting} />}
          <div className="wr slide" style={{ padding: '14px 20px', display: vm.quiet ? 'none' : undefined }}>
            {vm.skinds.map((c, i0) => (
              <button
                key={i0}
                type="button"
                className="b"
                aria-pressed={c.on}
                onClick={c.pick}
                style={{ borderColor: c.line, background: c.bg, color: c.ink }}
              >
                {c.name} <span style={{ fontWeight: 400 }}>{c.n}</span>
              </button>
            ))}
          </div>
          {vm.feed.map((x, i0) => (
            <div
              key={i0}
              style={{
                borderTop: '1px solid #E4E7ED',
                padding: '11px 20px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '10px 14px',
              }}
            >
              <span aria-hidden="true" className="av" style={{ background: x.abg, color: '#1B1726', borderRadius: x.rad }}>
                {x.ini}
              </span>
              <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                <div>
                  <button type="button" className="l nm" onClick={x.pick} style={{ fontWeight: 600, padding: 0, minHeight: 0 }}>
                    {x.name}
                  </button>{' '}
                  {x.text}
                </div>
                <div style={{ color: '#5A6272', fontSize: '13px' }}>
                  {x.sub}
                  {'. '}
                  {x.when}
                </div>
              </div>
              <span className="sc" style={{ background: x.sbg, color: x.sink }}>
                {x.n}
              </span>
              <div className="me" style={{ display: 'flex', gap: '6px' }}>
                <button type="button" className="b" onClick={x.save} disabled={x.dis}>
                  {x.sv}
                </button>
                <button type="button" className="b p" onClick={x.write}>
                  Write
                </button>
                <button type="button" className="b" aria-label={x.skipA} onClick={x.skip} style={{ padding: '4px 10px' }}>
                  ×
                </button>
              </div>
            </div>
          ))}
          <p hidden={vm.quiet} style={{ margin: 0, padding: '12px 20px', color: '#5A6272', borderTop: '1px solid #E4E7ED' }}>
            {vm.more}
          </p>
        </section>
        <div className="stk">
          <aside className="c" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Companies you watch</h2>
            {!vm.watched.length && (
              <span style={{ color: '#5A6272' }}>Add a company and we tell you when something changes there.</span>
            )}
            {vm.watched.map((x, i0) => (
              <div key={i0} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span aria-hidden="true" className="av" style={{ background: x.abg, color: '#1B1726', borderRadius: x.rad }}>
                  {x.ini}
                </span>
                <div style={{ flexGrow: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 500 }}>{x.name}</div>
                  <div style={{ fontSize: '13px', color: '#5A6272' }}>{x.text}</div>
                </div>
                <button type="button" className="b s" onClick={x.cut} aria-label={x.aria}>
                  ×
                </button>
              </div>
            ))}
            <form onSubmit={vm.addWatch} style={{ display: 'flex', gap: '6px' }}>
              <input
                className="i"
                aria-label="Company to watch"
                value={vm.wname}
                onChange={vm.setWname}
                placeholder="Company name"
              />
              <button type="submit" className="b">
                Watch
              </button>
            </form>
          </aside>
          <aside className="c" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Tell me when it happens</h2>
            {vm.alerts.map((x, i0) => (
              <div key={i0} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ flexGrow: 1 }}>
                  <div style={{ fontWeight: 500 }}>{x.name}</div>
                  <div style={{ fontSize: '13px', color: '#5A6272' }}>{x.why}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={x.on}
                  aria-label={x.aria}
                  onClick={x.flip}
                  className="sw"
                  style={{ background: x.track, justifyContent: x.side }}
                >
                  <span style={{ width: '18px', height: '18px', borderRadius: '9px', background: '#FFFFFF' }} />
                </button>
              </div>
            ))}
            <button type="button" className="b" onClick={vm.sigAuto} style={{ whiteSpace: 'normal' }}>
              Write to new matches automatically
            </button>
          </aside>
        </div>
      </div>
    </>
  );
}
