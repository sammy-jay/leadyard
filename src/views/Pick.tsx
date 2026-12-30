import React from 'react';

interface Chip {
  name: string;
  on: boolean;
  pick: () => void;
  line: string;
  bg: string;
  ink: string;
}
/** Buttons to switch on and off, with the less common choices in a menu at the end. */
export function Pick({ chips, more, add, label }: { chips: Chip[]; more?: string[]; add?: (x: string) => void; label?: string }) {
  return (
    <>
      {chips.map((c) => (
        <button
          key={c.name}
          type="button"
          className="b"
          aria-pressed={c.on}
          onClick={c.pick}
          style={{ borderColor: c.line, background: c.bg, color: c.ink }}
        >
          {c.name}
        </button>
      ))}
      {!!more?.length && (
        <select className="i" aria-label={label} value="" onChange={(e) => add!(e.target.value)} style={{ width: '150px' }}>
          <option value="">{label}</option>
          {more.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      )}
    </>
  );
}
