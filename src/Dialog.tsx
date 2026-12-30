import React from 'react';

export interface Field {
  k: string;
  name: string;
  type?: string;
  hint?: string;
  val?: string;
  optional?: boolean;
  /** "check" is a box to tick ("yes" or empty). With options it is a list to pick from. */
  options?: [value: string, name: string][];
  /** Shown only while this is true. */
  when?: (v: Record<string, string>) => boolean;
}
export interface DialogProps {
  title: string;
  text?: React.ReactNode;
  image?: string;
  copy?: string;
  fields?: Field[];
  yes?: string;
  /** The main button deletes or shuts something, so it is red. */
  danger?: boolean;
  no?: string;
  /** More buttons between the main one and Cancel. */
  more?: { name: string; go: () => void }[];
  /** Return a sentence to keep the dialog open and show it, or nothing to close. */
  go?: (v: Record<string, string>) => Promise<string | void> | string | void;
  close?: () => void;
}
const box: React.CSSProperties = {
  background: '#FFFFFF',
  borderRadius: '14px',
  padding: '24px',
  width: '100%',
  maxWidth: '440px',
  maxHeight: '100%',
  overflow: 'auto',
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  gap: '16px',
};
export function Dialog(p: DialogProps) {
  const [v, set] = React.useState<Record<string, string>>(() =>
      Object.fromEntries((p.fields || []).map((f) => [f.k, f.val || ''])),
    ),
    [err, setErr] = React.useState(''),
    [busy, setBusy] = React.useState(false),
    [copied, setCopied] = React.useState(false),
    ref = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    (ref.current?.querySelector('input,select,button') as HTMLElement | null)?.focus();
    return () => was?.focus?.();
  }, []);
  const shown = (p.fields || []).filter((f) => !f.when || f.when(v));
  const trap = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && !busy) p.close?.();
    if (e.key !== 'Tab') return;
    const L = [...ref.current!.querySelectorAll<HTMLElement>('input,select,button,a')].filter(
        (x) => !(x as HTMLButtonElement).disabled,
      ),
      a = L[0],
      z = L[L.length - 1];
    if (e.shiftKey && document.activeElement === a) {
      e.preventDefault();
      z.focus();
    } else if (!e.shiftKey && document.activeElement === z) {
      e.preventDefault();
      a.focus();
    }
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!p.go) return p.close?.();
    const miss = shown.find((f) => !f.optional && f.type !== 'check' && !v[f.k].trim());
    if (miss) return setErr('Fill in “' + miss.name + '” first.');
    setBusy(true);
    setErr('');
    const m = await p.go(v);
    if (m) {
      setErr(m);
      setBusy(false);
    } else p.close?.();
  };
  return (
    <div
      onMouseDown={(e) => {
        // A click beside the box closes it, unless something was typed.
        if (e.target === e.currentTarget && !busy && !p.fields?.some((f) => v[f.k] !== (f.val || ''))) p.close?.();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 41,
        background: 'rgba(27, 23, 38, 0.45)',
        display: 'grid',
        placeItems: 'center',
        padding: '20px',
      }}
    >
      <section ref={ref} role="dialog" aria-modal="true" aria-labelledby="dlgt" onKeyDown={trap} style={box}>
        <h2 id="dlgt" style={{ margin: 0, fontSize: '20px', fontWeight: 600, letterSpacing: '-0.015em' }}>
          {p.title}
        </h2>
        {p.text && <div style={{ color: '#414959', whiteSpace: 'pre-line' }}>{p.text}</div>}
        {p.image && (
          <img src={p.image} alt="QR code for your authenticator app" width={200} height={200} style={{ alignSelf: 'center' }} />
        )}
        {p.copy && (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <code
              style={{
                flex: '1',
                minWidth: 0,
                overflowWrap: 'anywhere',
                background: '#F0F1F4',
                borderRadius: '8px',
                padding: '10px 12px',
                fontSize: '13px',
              }}
            >
              {p.copy}
            </code>
            <button
              type="button"
              className="b"
              onClick={() =>
                navigator.clipboard.writeText(p.copy!).then(
                  () => setCopied(true),
                  () => setErr('Copying is blocked here. Select the text instead.'),
                )
              }
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        )}
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {shown.map((f) =>
            f.type === 'check' ? (
              <label key={f.k} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                <input
                  type="checkbox"
                  className="k"
                  checked={!!v[f.k]}
                  onChange={(e) => set({ ...v, [f.k]: e.target.checked ? 'yes' : '' })}
                />
                <span>{f.name}</span>
              </label>
            ) : (
              <label key={f.k} style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: 500 }}>
                {f.name}
                {f.optional ? ' (optional)' : ''}
                {f.options ? (
                  <select className="i" value={v[f.k]} onChange={(e) => set({ ...v, [f.k]: e.target.value })}>
                    {f.options.map(([k, name]) => (
                      <option key={k} value={k}>
                        {name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="i"
                    type={f.type || 'text'}
                    inputMode={f.type === 'number' ? 'decimal' : undefined}
                    step={f.type === 'number' ? 'any' : undefined}
                    value={v[f.k]}
                    autoComplete="off"
                    onChange={(e) => set({ ...v, [f.k]: e.target.value })}
                  />
                )}
                {f.hint && <span style={{ fontWeight: 400, color: '#5A6272', fontSize: '13px' }}>{f.hint}</span>}
              </label>
            ),
          )}
          <div role="alert">{err && <span style={{ color: '#A12626', fontWeight: 500 }}>{err}</span>}</div>
          <div className="wr">
            {p.yes && (
              <button type="submit" className={p.danger ? 'b p no' : 'b p'} disabled={busy}>
                {busy ? 'One moment…' : p.yes}
              </button>
            )}
            {p.more?.map((m) => (
              <button key={m.name} type="button" className="b" disabled={busy} onClick={m.go}>
                {m.name}
              </button>
            ))}
            <button type="button" className="b" onClick={p.close}>
              {p.no || 'Cancel'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
