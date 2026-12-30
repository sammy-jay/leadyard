'use client';
// The layout of the Contact and Remove my details pages: a form on the left, facts on the right.
import React from 'react';
import { Frame } from './Frame';

export const Talk = ({
  top,
  title,
  lead,
  facts,
  children,
}: {
  top: string;
  title: string;
  lead: string;
  facts: [string, React.ReactNode][];
  children: React.ReactNode;
}) => (
  <Frame top={top}>
    <main style={{ flexGrow: 1 }}>
      <section style={{ background: top }}>
        <div className="w" style={{ paddingTop: '48px', paddingBottom: '130px' }}>
          <h1
            className="g"
            style={{
              fontWeight: 800,
              fontSize: 'clamp(46px, 6vw, 84px)',
              lineHeight: 0.95,
              letterSpacing: '-0.035em',
              maxWidth: '11em',
            }}
          >
            {title}
          </h1>
          <p style={{ fontSize: '20px', maxWidth: '34em', margin: '20px 0 0' }}>{lead}</p>
        </div>
      </section>
      <section>
        <div
          className="w"
          style={{
            marginTop: '-84px',
            paddingBottom: '88px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '28px 56px',
            alignItems: 'flex-start',
          }}
        >
          <div
            style={{
              flex: '3 1 460px',
              minWidth: 0,
              background: '#FFFFFF',
              border: '2px solid #1B1726',
              borderRadius: '24px',
              padding: '34px',
              boxSizing: 'border-box',
            }}
          >
            {children}
          </div>
          <div style={{ flex: '2 1 300px', paddingTop: '108px' }}>
            {facts.map(([name, text], i) => (
              <div key={i} style={{ borderTop: '2px solid #1B1726', padding: '16px 0 24px' }}>
                <strong style={{ fontWeight: 600 }}>{name}</strong>
                <br />
                {text}
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  </Frame>
);
const label: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: 500 };
export const big: React.CSSProperties = { minHeight: '50px', fontSize: '17px' };
export const Field = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <label style={label}>
    {name}
    {children}
  </label>
);
/** Keeps a form's values, sends them, and remembers whether it worked. */
export function useForm<T extends Record<string, unknown>>(empty: T, send: (v: T) => Promise<string | void>) {
  const [v, set] = React.useState(empty),
    [busy, setBusy] = React.useState(false),
    [ok, setOk] = React.useState(false),
    [err, setErr] = React.useState('');
  return {
    v,
    busy,
    ok,
    err,
    text: (k: keyof T) => ({
      value: v[k] as string,
      onChange: (e: { target: { value: string } }) => set({ ...v, [k]: e.target.value }),
    }),
    set: (o: Partial<T>) => set({ ...v, ...o }),
    again: () => {
      set(empty);
      setOk(false);
    },
    submit: async (e: React.FormEvent) => {
      e.preventDefault();
      if (busy) return;
      setBusy(true);
      setErr('');
      try {
        const m = await send(v);
        if (m) setErr(m);
        else setOk(true);
      } catch (x) {
        setErr((x as Error).message);
      }
      setBusy(false);
    },
  };
}
export const Problem = ({ text }: { text: string }) => (
  <div role="alert" style={{ color: '#A12626', fontWeight: 500, display: text ? 'block' : 'none' }}>
    {text}
  </div>
);
export const Done = ({ title, text, again, more }: { title: string; text: string; again: string; more: () => void }) => (
  <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: '14px', alignItems: 'flex-start' }}>
    <h2 className="g" style={{ fontSize: '36px', fontWeight: 700 }}>
      {title}
    </h2>
    <p style={{ margin: 0 }}>{text}</p>
    <button type="button" className="b" onClick={more}>
      {again}
    </button>
  </div>
);
