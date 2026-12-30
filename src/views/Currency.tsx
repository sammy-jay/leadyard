import React from 'react';
import type { Cur } from '../../shared/plans.ts';

const NAMES: [Cur, string][] = [
  ['NGN', '₦ Naira'],
  ['USD', '$ US dollars'],
];
/** Switches the prices between the two currencies. */
export const Currency = ({ value, pick }: { value: Cur; pick: (c: Cur) => void }) => (
  <div className="seg" role="group" aria-label="Currency">
    {NAMES.map(([k, name]) => (
      <button key={k} type="button" aria-pressed={k === value} onClick={() => pick(k)}>
        {name}
      </button>
    ))}
  </div>
);
