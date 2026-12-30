import React from 'react';

export interface EmptyInfo {
  icon: string;
  title: string;
  text: string;
  /** The first one is the main button. */
  acts?: { name: string; go: () => void }[];
  steps?: string[];
}
/** What a screen shows before there is anything on it: what will appear here, and how to get it. */
export function Empty({ icon, title, text, acts = [], steps, children }: EmptyInfo & React.PropsWithChildren) {
  return (
    <div className="empty">
      <span className="eic">
        <svg
          aria-hidden="true"
          width={22}
          height={22}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={icon} />
        </svg>
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
      {steps && (
        <ol>
          {steps.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
      )}
      {acts.length > 0 && (
        <div className="wr">
          {acts.map((a, i) => (
            <button key={a.name} type="button" className={i ? 'b' : 'b p'} onClick={a.go}>
              {a.name}
            </button>
          ))}
        </div>
      )}
      {children}
    </div>
  );
}
/** Shown while something is being fetched. */
export function Waiting({ text }: { text: string }) {
  return (
    <div className="empty" role="status">
      <span className="spin" aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}
