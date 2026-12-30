import React from 'react';
import type { PhoneVM, Step } from '../models/steps';

const Icon = ({ d }: { d: string }) => (
  <svg
    aria-hidden="true"
    width={18}
    height={18}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);
const Add = ({ go, label }: { go: () => void; label: string }) => (
  <button type="button" className="stadd" aria-label={label} onClick={go}>
    <span aria-hidden="true">+</span>
  </button>
);

function List({ steps }: { steps: Step[] }) {
  return (
    <ol className="stl">
      {steps.map((x) => (
        <li key={x.id}>
          {x.again ? (
            <p className="stagain">Then goes on with “{x.name}”</p>
          ) : (
            <>
              <button type="button" className="stc" onClick={x.open} style={{ borderColor: x.line }}>
                <span className="sti" style={{ background: x.tint, color: x.ink }}>
                  <Icon d={x.icon} />
                </span>
                <span className="stt">
                  <strong>{x.name}</strong>
                  <span style={{ color: x.subInk }}>{x.sub}</span>
                </span>
                {x.right && <span className="str">{x.right}</span>}
              </button>
              {x.add && <Add go={x.add} label={'Add a step after ' + x.name} />}
              {x.ways.map((w) => (
                <section key={w.name} aria-label={w.name} className="stw">
                  <strong style={{ background: w.tint }}>{w.name}</strong>
                  {w.steps.length > 0 && <List steps={w.steps} />}
                  {w.add && <Add go={w.add} label={'Add a step: ' + w.name.toLowerCase()} />}
                </section>
              ))}
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

/** The automation as a list from top to bottom. Phones get this in place of the canvas. */
export function Steps({ vm }: { vm: PhoneVM }) {
  return (
    <section aria-label="Steps" className="steps">
      {vm.blank && (
        <>
          <h2>What should happen without you?</h2>
          {vm.plays.map((x) => (
            <button key={x.name} type="button" className="stp" onClick={x.use}>
              <strong>{x.name}</strong>
              <span>{x.text}</span>
            </button>
          ))}
          <button type="button" className="b" onClick={vm.first}>
            Add the first step myself
          </button>
        </>
      )}
      {!vm.blank && <h2>What happens, step by step</h2>}
      {vm.chains.map((c, i) => (
        <React.Fragment key={i}>
          {c.loose && <h2>Not connected yet</h2>}
          <List steps={c.steps} />
        </React.Fragment>
      ))}
      <div className="stf">
        <button type="button" className="b p" onClick={vm.assistant}>
          Ask the assistant
        </button>
        {vm.checks > 0 && (
          <button type="button" className="b" onClick={vm.check}>
            Checks <b className="ct">{vm.checks}</b>
          </button>
        )}
        {!vm.noUndo && (
          <button type="button" className="b" onClick={vm.undo}>
            Undo
          </button>
        )}
      </div>
      <p>
        <strong>{vm.costText}</strong>
        {vm.costMore && '. ' + vm.costMore + '.'}
      </p>
    </section>
  );
}
