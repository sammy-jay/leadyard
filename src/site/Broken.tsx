'use client';
// Shown when a screen stops working, in place of an empty page.
import React from 'react';

export function Broken({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  React.useEffect(() => console.error(error), [error]);
  return (
    <main
      style={{
        fontFamily: 'Inter, system-ui, sans-serif',
        color: '#161A22',
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        padding: '24px',
        boxSizing: 'border-box',
      }}
    >
      <div role="alert" style={{ maxWidth: '420px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <h1 className="g" style={{ margin: 0, fontWeight: 800, fontSize: '40px', lineHeight: 1 }}>
          Something broke
        </h1>
        <p style={{ margin: 0, fontSize: '16px' }}>Your work is saved. Try again, and tell us if it keeps happening.</p>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" className="b p" onClick={reset}>
            Try again
          </button>
          <a className="b" href="/home">
            Go to Home
          </a>
        </div>
      </div>
    </main>
  );
}
