// The header, footer and closing band that the public pages share.
import React from 'react';
import Link from 'next/link';

export const INK = '#1B1726';
const Header = ({ top }: { top: string }) => (
  <header className="hd" style={{ background: top }}>
    <div
      className="w"
      style={{
        paddingTop: '16px',
        paddingBottom: '16px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '6px 28px',
      }}
    >
      <Link href="/" className="g" style={{ fontWeight: 800, fontSize: '26px', color: '#1B1726', textDecoration: 'none' }}>
        Leadyard
      </Link>
      <nav
        className="nv"
        aria-label="Main"
        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 24px', fontSize: '16px' }}
      >
        <Link href="/how-it-works">How it works</Link>
        <Link href="/pricing">Pricing</Link>
        <Link href="/contact">Contact</Link>
        <Link href="/login">Log in</Link>
        <Link className="b p" href="/signup">
          Start free
        </Link>
        <details className="mob mnu">
          <summary>Menu</summary>
          <div>
            <Link href="/how-it-works">How it works</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/contact">Contact</Link>
            <Link href="/login">Log in</Link>
          </div>
        </details>
      </nav>
    </div>
  </header>
);
const Footer = () => (
  <footer className="ft" style={{ background: '#1B1726', color: '#FFFFFF' }}>
    <div
      className="w"
      style={{ paddingTop: '56px', paddingBottom: '36px', display: 'flex', flexDirection: 'column', gap: '44px' }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '32px 72px' }}>
        <div style={{ flex: '1 1 260px' }}>
          <Link href="/" className="g" style={{ fontWeight: 800, fontSize: '26px', color: '#FFFFFF', textDecoration: 'none' }}>
            Leadyard
          </Link>
          <p style={{ margin: '10px 0 0', color: '#D9D3E8', maxWidth: '24em' }}>
            Find customers, reach them and win them, from one place.
          </p>
        </div>
        <nav aria-label="Product">
          <strong style={{ color: '#FFC83D', fontWeight: 600 }}>Product</strong>
          <Link href="/how-it-works">How it works</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/signup">Start free</Link>
        </nav>
        <nav aria-label="Help">
          <strong style={{ color: '#FF9B7A', fontWeight: 600 }}>Help</strong>
          <Link href="/contact">Contact us</Link>
          <Link href="/login">Log in</Link>
          <Link href="/remove-me">Remove my details</Link>
        </nav>
        <nav aria-label="Legal">
          <strong style={{ color: '#7FDDB0', fontWeight: 600 }}>Legal</strong>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
      </div>
      <div style={{ color: '#D9D3E8' }}>
        {'© '}
        {new Date().getFullYear()}
        {' Leadyard'}
      </div>
    </div>
  </footer>
);
export const StartFree = ({ bg = '#7FDDB0', bar = '#FFF' }) => (
  <section style={{ background: bg, overflow: 'hidden' }}>
    <div
      className="w"
      style={{
        paddingTop: '72px',
        paddingBottom: '72px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '28px 56px',
      }}
    >
      <div style={{ flex: '1 1 480px' }}>
        <h2 className="g" style={{ fontWeight: 800, fontSize: 'clamp(38px, 5vw, 68px)', lineHeight: 1 }}>
          Your first 200 credits are on us
        </h2>
        <p style={{ margin: '14px 0 26px', fontSize: '19px', maxWidth: '34em' }}>
          Search for as long as you like. You use a credit only when we show you a way to reach someone.
        </p>
        <Link className="b p x" href="/signup">
          Start free
        </Link>
      </div>
      <svg aria-hidden="true" className="nart" width={330} height={200} viewBox="0 0 330 200" fill="none">
        <rect className="gr" x="10" y="120" width={60} height={80} rx="12" fill={bar} />
        <rect className="gr" x="84" y="82" width={60} height={118} rx="12" fill="#FFC83D" />
        <rect className="gr" x="158" y="44" width={60} height={156} rx="12" fill="#FF9B7A" />
        <path d="M256 200V22" stroke="#1B1726" strokeWidth="8" />
        <path className="bob" d="M260 26h66l-16 24 16 24h-66z" fill="#1B1726" />
      </svg>
    </div>
  </section>
);
export function Frame({
  top,
  end,
  footer = true,
  children,
}: {
  top: string;
  end?: React.ReactNode;
  footer?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        fontFamily: 'Inter, system-ui, sans-serif',
        color: INK,
        fontSize: '17px',
        lineHeight: 1.5,
        background: '#FFFFFF',
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Header top={top} />
      {children}
      {end}
      {footer && <Footer />}
    </div>
  );
}
