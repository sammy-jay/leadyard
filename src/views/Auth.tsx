import React from 'react';
import Link from 'next/link';
import type { AuthVM } from '../models/auth';

/** Sign-up. The other pages for people who are not signed in are in Enter.tsx. */
export function Auth({ vm }: { vm: AuthVM }) {
  return (
    <div className="row" style={{ flexGrow: 1, display: 'flex' }}>
      <main
        style={{
          flex: '1 1 0',
          boxSizing: 'border-box',
          padding: '40px 32px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <div style={{ width: '100%', maxWidth: '380px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <Link
            href="/"
            style={{
              fontFamily: 'Gabarito, Inter, sans-serif',
              fontWeight: 800,
              fontSize: '24px',
              letterSpacing: '-0.02em',
              color: '#1B1726',
              textDecoration: 'none',
            }}
          >
            Leadyard
          </Link>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <h1
              style={{
                margin: 0,
                fontFamily: 'Gabarito, Inter, sans-serif',
                fontSize: '38px',
                fontWeight: 700,
                letterSpacing: '-0.02em',
                lineHeight: '1.05',
              }}
            >
              {vm.title}
            </h1>
            <p style={{ margin: 0, color: '#5A6272', fontSize: '16px' }}>{vm.sub}</p>
          </div>
          <>
            <button type="button" className="b" onClick={vm.goGoogle} style={{ minHeight: '46px', fontSize: '16px' }}>
              Continue with Google
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: '#5A6272' }}>
              <span style={{ flex: '1', height: '1px', background: '#DCE0E7' }} />
              or
              <span style={{ flex: '1', height: '1px', background: '#DCE0E7' }} />
            </div>
          </>
          <form onSubmit={vm.submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: 500 }}>
              Work email
              <input
                className="i"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={vm.email}
                onChange={vm.setEmail}
                style={{ minHeight: '46px', fontSize: '16px' }}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: 500 }}>
              Password
              <input
                className="i"
                type="password"
                autoComplete={vm.passAuto}
                placeholder={vm.passHint}
                value={vm.pass}
                onChange={vm.setPass}
                style={{ minHeight: '46px', fontSize: '16px' }}
              />
            </label>

            <button type="submit" className="b p" disabled={vm.busy} style={{ minHeight: '46px', fontSize: '16px' }}>
              {vm.btn}
            </button>
            <span style={{ color: '#5A6272' }}>
              By creating an account you agree to the <Link href="/terms">terms</Link> and{' '}
              <Link href="/privacy">privacy policy</Link>.
            </span>
          </form>
          <div style={{ color: '#5A6272' }}>
            Already have an account?{' '}
            <Link href="/login" style={{ fontWeight: 500 }}>
              Log in
            </Link>
          </div>
        </div>
      </main>
      <aside
        style={{
          flex: '1 1 0',
          boxSizing: 'border-box',
          background: '#FFC83D',
          color: '#1B1726',
          padding: '48px 56px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: '34px',
          overflow: 'hidden',
        }}
      >
        <svg aria-hidden="true" className="nart" width="100%" height={230} viewBox="0 0 520 230" fill="none">
          <path
            d="M92 120h90c40 0 26-66 66-66h66M182 120c44 0 28 66 66 66h66M392 54c50 0 30 66 74 66M392 186c50 0 30-66 74-66"
            stroke="#1B1726"
            strokeWidth="4"
          />
          <circle cx="60" cy="120" r="44" fill="#FFF" />
          <circle cx="52" cy="112" r="17" stroke="#1B1726" strokeWidth="7" />
          <path d="M65 125l16 16" stroke="#1B1726" strokeWidth="8" strokeLinecap="round" />
          <g>
            <rect x="314" y="16" width={78} height={76} rx="22" fill="#C3B1FF" />
            <path d="M334 42h38M334 62h24" stroke="#1B1726" strokeWidth="7" strokeLinecap="round" />
          </g>
          <path d="M314 224v-38a39 39 0 0 1 78 0v38z" fill="#FF9B7A" />
          <circle cx="341" cy="188" r="5" fill="#1B1726" />
          <circle cx="365" cy="188" r="5" fill="#1B1726" />
          <circle cx="478" cy="120" r="36" fill="#1B1726" />
          <path d="M462 120l12 12 22-26" stroke="#7FDDB0" strokeWidth="8" strokeLinecap="round" />
        </svg>
        <h2
          style={{
            margin: 0,
            fontFamily: 'Gabarito, Inter, sans-serif',
            fontSize: '50px',
            fontWeight: 800,
            letterSpacing: '-0.025em',
            lineHeight: 1,
            maxWidth: '10em',
            textWrap: 'balance',
          }}
        >
          Find them. Write to them. Win them.
        </h2>
        <p style={{ margin: 0, fontSize: '18px', maxWidth: '28em' }}>
          Search for the customers you want, let automations do the follow-up, and step in when someone is ready to buy.
        </p>
      </aside>
    </div>
  );
}
