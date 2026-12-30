import React from 'react';
import { Empty } from './Empty';
import type { TasksVM } from '../models/tasks';

export function Tasks({ vm }: { vm: TasksVM }) {
  return (
    <>
      <section className="band">
        <div>
          <h1>To do</h1>
          <p className="dt">The parts that need a person: calls to make, messages to approve. Work through them one at a time.</p>
        </div>
      </section>
      <div
        className={'row' + (vm.tAny ? ' two' : '') + (vm.picked ? ' picked' : '')}
        style={{ flexGrow: 1, display: 'flex', minWidth: 0 }}
      >
        <section
          hidden={vm.tBare}
          className="lst"
          aria-label="Task list"
          style={{ width: '380px', flex: 'none', boxSizing: 'border-box', borderRight: '1px solid #DCE0E7' }}
        >
          <div className="wr" style={{ padding: '12px 14px' }}>
            {vm.tfs.map((c, i0) => (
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
          {vm.tl.map((x, i0) => (
            <button
              key={i0}
              type="button"
              className="l"
              onClick={x.pick}
              aria-pressed={x.on}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                background: x.bg,
                borderTop: '1px solid #E4E7ED',
                padding: '12px 14px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <span
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '9px',
                  background: '#FFE49A',
                  color: '#1B1726',
                  display: 'grid',
                  placeItems: 'center',
                  flex: 'none',
                }}
              >
                <svg
                  aria-hidden="true"
                  width={17}
                  height={17}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={x.icon} />
                </svg>
              </span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 600 }}>{x.who}</span>
                <span style={{ display: 'block' }}>{x.what}</span>
                <span style={{ display: 'block', fontSize: '13px', color: '#5A6272' }}>{x.auto}</span>
              </span>
            </button>
          ))}
        </section>
        <section
          aria-label="Current task"
          style={{
            flex: '1 1 0',
            minWidth: 0,
            background: '#F7F7FA',
            padding: 'clamp(16px, 3vw, 28px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          {vm.tNone && <Empty {...vm.start} />}
          {vm.tAny && (
            <button type="button" className="b mob" onClick={vm.back} style={{ alignSelf: 'flex-start', marginBottom: '14px' }}>
              Back
            </button>
          )}
          {vm.tAny && (
            <div
              className="c"
              style={{
                width: '100%',
                maxWidth: '620px',
                boxSizing: 'border-box',
                padding: '26px',
                display: 'flex',
                flexDirection: 'column',
                gap: '18px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span
                  aria-hidden="true"
                  className="av"
                  style={{ background: vm.tc.abg, color: '#1B1726', borderRadius: vm.tc.rad }}
                >
                  {vm.tc.ini}
                </span>
                <div style={{ flexGrow: 1 }}>
                  <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 600, letterSpacing: '-0.015em' }}>{vm.tc.what}</h2>
                  <div style={{ color: '#5A6272' }}>
                    {vm.tc.who}
                    {'. '}
                    {vm.tc.auto}
                  </div>
                </div>
                <span style={{ color: '#5A6272', whiteSpace: 'nowrap' }}>{vm.tc.left}</span>
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: 600 }}>
                {vm.tc.label}
                <textarea
                  className="i"
                  rows={9}
                  value={vm.tc.text}
                  onChange={vm.tc.setText}
                  style={{ fontWeight: 400, resize: 'vertical', lineHeight: '1.55', fontSize: '15px' }}
                />
              </label>
              {vm.tc.open && (
                <div className="wr">
                  <button type="button" className="b p" onClick={vm.tc.finish} style={{ minHeight: '42px', padding: '6px 20px' }}>
                    {vm.tc.go}
                  </button>
                  <button type="button" className="b" onClick={vm.tc.skip} style={{ minHeight: '42px' }}>
                    Tomorrow
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
