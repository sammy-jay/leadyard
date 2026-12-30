import React from 'react';
import type { ShellVM } from '../models/shell';

const Icon = ({ d, size }: { d: string; size: number }) => (
  <svg
    aria-hidden="true"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);
export function Shell({ vm, screen }: { vm: ShellVM; screen: React.ReactNode }) {
  return (
    <>
      <div
        style={{
          ['--sec' as string]: vm.sec,
          fontFamily: 'Inter, system-ui, sans-serif',
          color: '#161A22',
          fontSize: '14px',
          lineHeight: '1.45',
          background: '#FFFFFF',
          minHeight: 'var(--full, 100vh)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {!vm.isApp && screen}
        {vm.isApp && (
          <div className="row app" style={{ flexGrow: 1, display: 'flex', minWidth: 0 }}>
            <aside
              className="side"
              style={{
                width: vm.sideW,
                flex: 'none',
                boxSizing: 'border-box',
                background: '#1B1726',
                color: '#CFC9DC',
                padding: '12px 10px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: vm.sideJ, minHeight: '36px' }}>
                {vm.wide && (
                  <span
                    style={{
                      fontFamily: 'Gabarito, Inter, sans-serif',
                      fontWeight: 800,
                      fontSize: '22px',
                      letterSpacing: '-0.02em',
                      color: '#FFFFFF',
                      paddingLeft: '10px',
                      flexGrow: 1,
                    }}
                  >
                    Leadyard
                  </span>
                )}
                <button
                  type="button"
                  className="tog"
                  onClick={vm.flipSide}
                  aria-label={vm.sideLabel}
                  title={vm.sideLabel}
                  aria-expanded={vm.wide}
                  style={{
                    width: '36px',
                    height: '36px',
                    border: 0,
                    borderRadius: '8px',
                    background: 'transparent',
                    color: '#CFC9DC',
                    cursor: 'pointer',
                    display: 'grid',
                    placeItems: 'center',
                    padding: 0,
                  }}
                >
                  <svg
                    aria-hidden="true"
                    width={19}
                    height={19}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={vm.sideIcon} />
                  </svg>
                </button>
              </div>
              <nav className="nav" aria-label="Main" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {vm.nav.map((g, i0) => (
                  <div key={i0} className="ng" style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    {g.show && (
                      <span
                        className="gl"
                        style={{
                          fontFamily: 'Gabarito, Inter, sans-serif',
                          fontSize: '14px',
                          fontWeight: 600,
                          color: g.col,
                          padding: '2px 10px',
                        }}
                      >
                        {g.name}
                      </span>
                    )}
                    {g.line && (
                      <span
                        className="gl"
                        aria-hidden="true"
                        style={{ height: '3px', width: '16px', borderRadius: '2px', background: g.col, margin: '0 auto 6px' }}
                      />
                    )}
                    {g.items.map((n, i1) => (
                      <button
                        key={i1}
                        type="button"
                        className={n.cls}
                        onClick={n.go}
                        aria-current={n.cur}
                        aria-label={n.name}
                        title={n.tip}
                        style={{
                          font: 'inherit',
                          fontWeight: n.w,
                          color: n.ink,
                          background: n.bg,
                          border: 0,
                          borderRadius: '9px',
                          minHeight: '37px',
                          padding: '6px 10px',
                          cursor: 'pointer',
                          textAlign: 'left',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: vm.sideJ,
                          gap: '11px',
                          position: 'relative',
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
                          style={{ flex: 'none' }}
                        >
                          <path d={n.icon} />
                        </svg>
                        {vm.wide && <span style={{ flexGrow: 1 }}>{n.name}</span>}
                        {n.count && <span style={{ fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}>{n.count}</span>}
                        {n.dot && (
                          <span
                            style={{
                              position: 'absolute',
                              top: '6px',
                              right: '7px',
                              width: '8px',
                              height: '8px',
                              borderRadius: '4px',
                              background: '#FF9B7A',
                            }}
                          />
                        )}
                      </button>
                    ))}
                  </div>
                ))}
              </nav>
              {vm.wide && (
                <button
                  type="button"
                  className="foot"
                  onClick={vm.goCredits}
                  style={{
                    font: 'inherit',
                    marginTop: 'auto',
                    border: 0,
                    borderRadius: '10px',
                    background: '#2D2740',
                    color: '#FFFFFF',
                    padding: '12px',
                    cursor: 'pointer',
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '7px',
                  }}
                >
                  <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#CFC9DC' }}>Credits left</span>
                    <strong style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{vm.credits}</strong>
                  </span>
                  <span
                    aria-hidden="true"
                    style={{ display: 'block', height: '5px', background: '#4A4260', borderRadius: '3px' }}
                  >
                    <span
                      style={{ display: 'block', height: '5px', width: vm.creditW, background: '#FFC83D', borderRadius: '3px' }}
                    />
                  </span>
                </button>
              )}
            </aside>
            <div style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <header
                className="top"
                style={{
                  padding: '9px 20px',
                  borderBottom: '1px solid #DCE0E7',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '8px 16px',
                  background: '#FFFFFF',
                }}
              >
                <form
                  role="search"
                  onSubmit={vm.gForm}
                  style={{ flex: '1 1 260px', maxWidth: '520px', marginRight: 'auto', position: 'relative' }}
                >
                  <input
                    className="i"
                    id="gq"
                    type="search"
                    aria-label="Search Leadyard"
                    aria-keyshortcuts="/"
                    value={vm.gq}
                    onChange={vm.setGq}
                    placeholder="Go to a page, or find a saved lead"
                    style={{ background: '#F7F7FA', borderColor: '#DCE0E7' }}
                  />
                  {vm.gOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        zIndex: 20,
                        left: 0,
                        right: 0,
                        top: '40px',
                        background: '#FFFFFF',
                        border: '1px solid #CBD1DC',
                        borderRadius: '10px',
                        boxShadow: '0 10px 30px rgba(27, 23, 38, 0.18)',
                        padding: '6px',
                      }}
                    >
                      {vm.gRes.map((x, i0) => (
                        <button
                          key={i0}
                          type="button"
                          className={i0 ? 'l hv' : 'l hv gfirst'}
                          onClick={x.go}
                          style={{
                            width: '100%',
                            minHeight: '38px',
                            padding: '6px 10px',
                            borderRadius: '7px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: '12px',
                          }}
                        >
                          <span>{x.name}</span>
                          <span style={{ color: '#5A6272', whiteSpace: 'nowrap' }}>{x.kind}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </form>
                <button
                  type="button"
                  className="b"
                  onClick={vm.goCredits}
                  style={{ display: 'flex', alignItems: 'center', gap: '7px', fontVariantNumeric: 'tabular-nums' }}
                >
                  <svg aria-hidden="true" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#1B1726" strokeWidth="2">
                    <path d="M12 4c4.400 0 8 1.300 8 3s-3.600 3-8 3-8-1.300-8-3 3.600-3 8-3M4 7v10c0 1.700 3.600 3 8 3s8-1.300 8-3V7M4 12c0 1.700 3.600 3 8 3s8-1.300 8-3" />
                  </svg>
                  <span>{vm.credits}</span>
                  <span className="cw">credits</span>
                </button>
                <button
                  type="button"
                  onClick={vm.goSettings}
                  aria-label="Your settings"
                  title="Your settings"
                  style={{
                    width: '36px',
                    height: '36px',
                    border: 0,
                    borderRadius: '50%',
                    background: '#FFB3D1',
                    color: '#1B1726',
                    font: 'inherit',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {vm.me}
                </button>
              </header>
              <main style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>{screen}</main>
              {vm.more && (
                <>
                  <button type="button" className="shade" aria-label="Close the menu" onClick={vm.flipMore} />
                  <nav className="more" aria-label="All pages">
                    {vm.rest.map((n) => (
                      <button key={n.name} type="button" onClick={n.go} aria-current={n.cur}>
                        <span style={{ background: n.col }}>
                          <Icon d={n.icon} size={19} />
                        </span>
                        {n.name}
                      </button>
                    ))}
                  </nav>
                </>
              )}
              <nav className="nmob" aria-label="Phone menu">
                {vm.tabs.map((n) => (
                  <button key={n.name} type="button" onClick={n.go} aria-current={n.cur}>
                    <Icon d={n.icon} size={21} />
                    {n.name}
                    {n.n > 0 && <i>{n.n}</i>}
                  </button>
                ))}
                <button type="button" onClick={vm.flipMore} aria-expanded={vm.more}>
                  <Icon d="M4 7h16M4 12h16M4 17h16" size={21} />
                  More
                  {vm.moreN > 0 && !vm.more && <i>{vm.moreN}</i>}
                </button>
              </nav>
            </div>
          </div>
        )}
        {vm.hasAsk && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 40,
              background: 'rgba(27, 23, 38, 0.45)',
              display: 'grid',
              placeItems: 'center',
              padding: '20px',
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="askt"
              style={{
                background: '#FFFFFF',
                borderRadius: '14px',
                padding: '24px',
                width: '100%',
                maxWidth: '400px',
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
              }}
            >
              <h2 id="askt" style={{ margin: 0, fontSize: '20px', fontWeight: 600, letterSpacing: '-0.015em' }}>
                {vm.askTitle}
              </h2>
              <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px 16px' }}>
                {vm.askLines.map((x, i0) => (
                  <div key={i0} style={{ display: 'contents' }}>
                    <dt style={{ color: '#414959' }}>{x.k}</dt>
                    <dd style={{ margin: 0, fontWeight: 600, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{x.v}</dd>
                  </div>
                ))}
              </dl>
              <p style={{ margin: 0, color: '#5A6272' }}>{vm.askSkip}</p>
              <div className="wr">
                <button type="button" className="b p" onClick={vm.askYes}>
                  {vm.askOk}
                </button>
                <button type="button" className="b" onClick={vm.askNo}>
                  Cancel
                </button>
              </div>
            </section>
          </div>
        )}
        <div
          role="status"
          className="toast"
          style={{
            position: 'fixed',
            zIndex: 50,
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          {vm.hasToast && (
            <span
              style={{
                background: '#161A22',
                color: '#FFFFFF',
                borderRadius: '9px',
                padding: '12px 18px',
                margin: '0 16px',
                fontWeight: 500,
              }}
            >
              {vm.toast}
            </span>
          )}
        </div>
      </div>
    </>
  );
}
