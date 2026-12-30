'use client';
// The real app inside the landing page, running on sample leads that live only in the visitor's browser.
import React from 'react';
import Link from 'next/link';
import type { Row } from '../../shared/leads.ts';

type Loaded = { App: typeof import('../App').App; Sample: typeof import('./sample').Sample; data: Row };
const load = async (): Promise<Loaded> => {
  const [{ App }, { Sample }, r] = await Promise.all([import('../App'), import('./sample'), fetch('/api/demo')]);
  if (!r.ok) throw new Error('No sample');
  return { App, Sample, data: await r.json() };
};
export function Demo({ start }: { start: string }) {
  const box = React.useRef<HTMLDivElement>(null),
    [on, setOn] = React.useState<{ App: Loaded['App']; sample: InstanceType<Loaded['Sample']> } | null>(null),
    [bad, setBad] = React.useState(false);
  // It is a lot to load, so wait until the visitor is getting close.
  React.useEffect(() => {
    const io = new IntersectionObserver(
      (e) => {
        if (!e.some((x) => x.isIntersecting)) return;
        io.disconnect();
        load().then(
          (m) => setOn({ App: m.App, sample: new m.Sample(m.data) }),
          () => setBad(true),
        );
      },
      { rootMargin: '900px' },
    );
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);
  return (
    <div className="lbox" ref={box}>
      <div className="live">
        {on && (
          <div className="demo" role="region" aria-label="Leadyard with sample leads" tabIndex={-1}>
            <on.App sample={on.sample} start={start} />
          </div>
        )}
        {bad && (
          <p style={{ color: '#161A22', textAlign: 'center', padding: '80px 24px', fontSize: '22px' }}>
            The sample did not load. <Link href="/signup">Start free</Link> to see the app itself.
          </p>
        )}
      </div>
    </div>
  );
}
