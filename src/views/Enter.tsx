// Log in, reset password, confirm email, join a team and two-step sign-in. Sign-up has its own screen.
import React from 'react';
import Link from 'next/link';
import type { AuthVM } from '../models/auth';

const ART = {
  ghost: {
    bg: '#C3B1FF',
    svg: (
      <svg width={420} height={360} viewBox="0 0 420 360" fill="none">
        <path d="M70 340V170a140 140 0 0 1 280 0v170z" fill="#FFF" />
        <circle cx="160" cy="190" r="13" fill="#1B1726" />
        <circle cx="260" cy="190" r="13" fill="#1B1726" />
        <path d="M178 236c20 20 44 20 64 0" stroke="#1B1726" strokeWidth="9" strokeLinecap="round" />
        <g>
          <circle cx="350" cy="90" r="44" fill="#FFC83D" />
          <rect x="24" y="60" width={66} height={66} rx="16" fill="#1B1726" />
        </g>
      </svg>
    ),
  },
  key: {
    bg: '#FFC83D',
    svg: (
      <svg width={420} height={340} viewBox="0 0 420 340" fill="none">
        <g>
          <circle cx="130" cy="150" r="86" stroke="#1B1726" strokeWidth="34" fill="#FFF" />
        </g>
        <path d="M210 190l150 110M304 260l-34 44M340 284l-26 36" stroke="#1B1726" strokeWidth="34" strokeLinecap="round" />
      </svg>
    ),
  },
  letter: {
    bg: '#A9D4FF',
    svg: (
      <svg width={440} height={340} viewBox="0 0 440 340" fill="none">
        <rect x="50" y="100" width={340} height={210} rx="26" fill="#FFF" />
        <path d="M64 122l156 110 156-110" stroke="#1B1726" strokeWidth="13" strokeLinejoin="round" />
        <circle cx="376" cy="96" r="42" fill="#FF9B7A" />
        <path d="M358 96l13 13 24-27" stroke="#1B1726" strokeWidth="10" fill="none" strokeLinecap="round" />
      </svg>
    ),
  },
};
const label: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: 500 },
  big: React.CSSProperties = { minHeight: '50px', fontSize: '17px' },
  link: React.CSSProperties = { color: '#3A2FB8', padding: '6px 0' };
const CODE: React.CSSProperties = {
  minHeight: '68px',
  fontSize: '32px',
  letterSpacing: '0.3em',
  textAlign: 'center',
  fontVariantNumeric: 'tabular-nums',
};
export function Enter({ vm }: { vm: AuthVM }) {
  const art = ART[vm.art],
    // The design's log-in and code screens have taller buttons than its password screen.
    tall: React.CSSProperties | undefined = vm.art === 'key' ? undefined : { boxSizing: 'content-box' };
  const inner = (
    <>
      {vm.sent ? (
        <>
          <div role="status" style={{ background: '#7FDDB0', borderRadius: '16px', padding: '20px 22px' }}>
            <strong style={{ fontWeight: 600 }}>{vm.sent[0]}</strong> {vm.sent[1]}
          </div>
          <button type="button" className="b x" onClick={vm.again}>
            Use a different email
          </button>
        </>
      ) : (
        <form onSubmit={vm.submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {vm.hasEmail && (
            <label style={label}>
              Work email
              <input
                className="i"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                style={big}
                value={vm.email}
                onChange={vm.setEmail}
              />
            </label>
          )}
          {vm.hasPass && (
            <label style={label}>
              {vm.passName}
              <input
                className="i"
                type="password"
                autoComplete={vm.passAuto}
                placeholder={vm.passHint}
                style={big}
                value={vm.pass}
                onChange={vm.setPass}
              />
            </label>
          )}
          {vm.hasCode && (
            <label style={label}>
              Code
              <input
                className="i"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={vm.codeMax}
                placeholder="000000"
                autoFocus
                style={CODE}
                value={vm.code}
                onChange={vm.setCode}
              />
            </label>
          )}
          <button type="submit" className="b p x" style={tall} disabled={vm.busy}>
            {vm.btn}
          </button>
        </form>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px 20px' }}>
        {vm.links.map((l) =>
          l.href ? (
            <Link key={l.name} href={l.href} style={l.pad ? { padding: '6px 0' } : undefined}>
              {l.name}
            </Link>
          ) : (
            <button key={l.name} type="button" className="l" onClick={l.go} style={link}>
              {l.name}
            </button>
          ),
        )}
      </div>
    </>
  );
  return (
    <div style={{ color: '#1B1726', fontSize: '17px', lineHeight: 1.5, flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
      <div className="row" style={{ flexGrow: 1, display: 'flex' }}>
        <main
          style={{ flex: '1 1 0', boxSizing: 'border-box', padding: '32px 28px 56px', display: 'flex', flexDirection: 'column' }}
        >
          <div>
            <Link href="/" className="g" style={{ fontWeight: 800, fontSize: '26px', color: '#1B1726', textDecoration: 'none' }}>
              Leadyard
            </Link>
          </div>
          <div
            style={{
              width: '100%',
              maxWidth: '420px',
              margin: 'auto',
              paddingTop: '32px',
              display: 'flex',
              flexDirection: 'column',
              gap: '20px',
            }}
          >
            <div>
              <h1 className="g" style={{ fontWeight: 700, fontSize: '44px', lineHeight: 1 }}>
                {vm.title}
              </h1>
              <p style={{ margin: '10px 0 0', color: '#4A4458' }}>{vm.sub}</p>
            </div>
            {vm.google && (
              <>
                <button type="button" className="b x" style={tall} onClick={vm.goGoogle}>
                  Continue with Google
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: '#5A6272' }}>
                  <span style={{ flex: 1, height: '1px', background: '#CFC9DC' }} />
                  or
                  <span style={{ flex: 1, height: '1px', background: '#CFC9DC' }} />
                </div>
              </>
            )}
            {inner}
          </div>
        </main>
        <aside
          aria-hidden="true"
          className="nart"
          style={{ flex: '1 1 0', background: art.bg, display: 'grid', placeItems: 'center', overflow: 'hidden' }}
        >
          {art.svg}
        </aside>
      </div>
    </div>
  );
}
