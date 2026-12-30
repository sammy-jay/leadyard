import React from 'react';
import { Pick } from './Pick';
import type { SetupVM } from '../models/setup';

export function Setup({ vm }: { vm: SetupVM }) {
  return (
    <>
      <header
        style={{
          padding: '20px 32px',
          borderBottom: '1px solid #DCE0E7',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <span style={{ fontFamily: 'Gabarito, Inter, sans-serif', fontWeight: 800, fontSize: '22px', letterSpacing: '-0.02em' }}>
          Leadyard
        </span>
        <span style={{ color: '#5A6272', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span aria-hidden="true" style={{ display: 'flex', gap: '5px' }}>
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                style={{ width: '26px', height: '6px', borderRadius: '3px', background: n <= vm.stepNo ? '#FFC83D' : '#E4E0EE' }}
              />
            ))}
          </span>
          {'Step '}
          {vm.stepNo}
          {' of 3'}
        </span>
      </header>
      <main
        style={{
          flexGrow: 1,
          boxSizing: 'border-box',
          width: '100%',
          maxWidth: '780px',
          margin: '0 auto',
          padding: 'clamp(28px, 6vw, 56px) 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '30px',
        }}
      >
        {vm.step1 && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <h1 className="h">Welcome. Who are you?</h1>
              <p style={{ margin: 0, fontSize: '16px', color: '#5A6272' }}>
                Your messages are signed with these. You can change them later.
              </p>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: '16px',
                fontSize: '16px',
              }}
            >
              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: 500 }}>
                Your name
                <input
                  className="i"
                  autoComplete="name"
                  value={vm.name}
                  onChange={vm.setName}
                  placeholder="Ada Obi"
                  style={{ minHeight: '46px' }}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: 500 }}>
                Business name
                <input
                  className="i"
                  autoComplete="organization"
                  value={vm.biz}
                  onChange={vm.setBiz}
                  placeholder="Obi Web Studio"
                  style={{ minHeight: '46px' }}
                />
              </label>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <h2 style={{ margin: 0, fontSize: '19px', fontWeight: 600 }}>What do you want to do first?</h2>
              <p style={{ margin: 0, color: '#5A6272' }}>You get both. This only decides where you land.</p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
              {vm.goals.map((g, i0) => (
                <button
                  key={i0}
                  type="button"
                  onClick={g.pick}
                  aria-pressed={g.on}
                  style={{
                    font: 'inherit',
                    color: '#161A22',
                    cursor: 'pointer',
                    textAlign: 'left',
                    border: `2px solid ${g.line}`,
                    background: g.bg,
                    borderRadius: '12px',
                    padding: '24px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }}
                >
                  <svg
                    aria-hidden="true"
                    width={32}
                    height={32}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#1B1726"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={g.icon} />
                  </svg>
                  <span style={{ fontSize: '19px', fontWeight: 600 }}>{g.name}</span>
                  <span style={{ fontSize: '15px', color: '#414959' }}>{g.text}</span>
                </button>
              ))}
            </div>
          </>
        )}
        {vm.step2 && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <h1 className="h">Describe your ideal customer</h1>
              <p style={{ margin: 0, fontSize: '16px', color: '#5A6272' }}>
                Every lead gets a score from this, so the best ones come first.
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '22px', fontSize: '16px' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: 500 }}>
                What do you sell?
                <input
                  className="i"
                  value={vm.sell}
                  onChange={vm.setSell}
                  placeholder="Websites for restaurants"
                  style={{ minHeight: '46px' }}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: 500 }}>
                Who do you want to reach first?
                <input className="i" value={vm.ideal} onChange={vm.setIdeal} style={{ minHeight: '46px' }} />
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', fontSize: '14px' }}>
                <span style={{ color: '#5A6272' }}>Examples</span>
                {vm.ideals.map((x, i0) => (
                  <button key={i0} type="button" className="b" onClick={x.pick}>
                    {x.name}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <strong style={{ fontWeight: 600, fontSize: '16px' }}>Industries they are in</strong>
                <div className="wr">
                  <Pick chips={vm.icpInd} more={vm.indMore} add={vm.addInd} label="More industries" />
                </div>
                <strong style={{ fontWeight: 600, fontSize: '16px', paddingTop: '10px' }}>Cities they are in</strong>
                <div className="wr">
                  <Pick chips={vm.icpCity} more={vm.cityMore} add={vm.addCity} label="More cities" />
                </div>
              </div>
            </div>
          </>
        )}
        {vm.step3 && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <h1 className="h">Connect the apps you message from</h1>
              <p style={{ margin: 0, fontSize: '16px', color: '#5A6272' }}>
                You can search for leads without this. Automations need at least one.
              </p>
            </div>
            <div className="c">
              {vm.apps4.map((a, i0) => (
                <div
                  key={i0}
                  style={{
                    padding: '16px 20px',
                    borderBottom: '1px solid #E4E7ED',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <div style={{ flex: '1 1 260px' }}>
                    <div style={{ fontSize: '16px', fontWeight: 600 }}>{a.name}</div>
                    <div style={{ color: '#5A6272' }}>{a.use}</div>
                  </div>
                  <button type="button" className={a.cls} onClick={a.flip}>
                    {a.btn}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
          <button
            type="button"
            className="b"
            onClick={vm.back}
            style={{ minHeight: '46px', padding: '6px 20px', fontSize: '16px' }}
          >
            {vm.backText}
          </button>
          <button
            type="button"
            className="b p"
            onClick={vm.next}
            disabled={vm.busy}
            style={{ minHeight: '46px', padding: '6px 24px', fontSize: '16px' }}
          >
            {vm.nextText}
          </button>
        </div>
      </main>
    </>
  );
}
