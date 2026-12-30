import React from 'react';
import Link from 'next/link';
import { Frame } from './Frame';

export const NotFound = () => (
  <Frame top="#FF9B7A" footer={false}>
    <main style={{ flexGrow: 1, background: '#FF9B7A', display: 'grid', placeItems: 'center', padding: '20px 24px 60px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '40px 72px' }}>
        <svg aria-hidden="true" width={360} height={330} viewBox="0 0 360 330" fill="none">
          <path d="M60 320V160a120 120 0 0 1 240 0v160l-40-30-40 30-40-30-40 30-40-30z" fill="#FFF" />
          <circle cx="140" cy="170" r="12" fill="#1B1726" />
          <circle cx="220" cy="170" r="12" fill="#1B1726" />
          <circle cx="180" cy="214" r="15" fill="#1B1726" />
          <g className="bob">
            <circle cx="318" cy="60" r="30" fill="#FFC83D" />
            <rect x="8" y="70" width={44} height={44} rx="11" fill="#C3B1FF" />
          </g>
        </svg>
        <div style={{ maxWidth: '460px' }}>
          <h1 className="g" style={{ fontWeight: 800, fontSize: 'clamp(48px, 6vw, 84px)', lineHeight: 0.95 }}>
            This one got away
          </h1>
          <p style={{ fontSize: '20px', margin: '18px 0 26px' }}>
            The page you wanted is not here. It may have moved, or the link has a typo.
          </p>
          <div className="wr">
            <Link className="b p x" href="/">
              Back to the start
            </Link>
            <Link className="b x" href="/contact">
              Tell us about it
            </Link>
          </div>
        </div>
      </div>
    </main>
  </Frame>
);
