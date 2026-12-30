import React from 'react';
import { Empty } from './Empty';
import type { AutomationsVM } from '../models/automations';

export function Automations({ vm }: { vm: AutomationsVM }) {
  return (
    <>
      <section className="band">
        <div>
          <h1>Automations</h1>
          <p>Describe what should happen, and we build it. Nothing is sent before you turn it on.</p>
          <form onSubmit={vm.aiNew} style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '12px' }}>
            <textarea
              className="i"
              aria-label="Describe an automation"
              rows={3}
              value={vm.prompt}
              onChange={vm.setPrompt}
              placeholder="When a lead joins my list, send an email, wait 3 days..."
              style={{ resize: 'vertical', fontSize: '16px', borderColor: '#1B1726' }}
            />
            <div className="wr slide">
              <button type="submit" className="b p">
                Build it for me
              </button>
              <button type="button" onClick={vm.newAuto} className="b">
                Start empty
              </button>
              <span style={{ marginLeft: '6px' }}>Or try</span>
              {vm.ideas.map((x, i0) => (
                <button key={i0} type="button" className="qk" onClick={x.pick}>
                  {x.name}
                </button>
              ))}
            </div>
          </form>
        </div>
      </section>
      <div
        style={{
          background: '#F7F7FA',
          flexGrow: 1,
          padding: '16px 20px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px',
        }}
      >
        <div role="group" aria-label="View" style={{ display: 'flex', gap: '22px', borderBottom: '1px solid #DCE0E7' }}>
          {vm.atabs.map((t, i0) => (
            <button
              key={i0}
              type="button"
              onClick={t.pick}
              aria-pressed={t.on}
              style={{
                font: 'inherit',
                fontWeight: t.w,
                color: '#2B3240',
                background: 'transparent',
                border: 0,
                borderBottom: `3px solid ${t.line}`,
                padding: '7px 0 8px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {t.name} <span style={{ color: '#5A6272', fontWeight: 400 }}>{t.n}</span>
            </button>
          ))}
        </div>
        {vm.aMine && vm.noAutos && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: '10px 20px' }}>
            <div style={{ flex: '1 1 320px' }}>
              <h2 style={{ margin: 0, fontFamily: 'Gabarito, Inter, sans-serif', fontSize: '24px', fontWeight: 700 }}>
                Start with one that works
              </h2>
              <p style={{ margin: '4px 0 0', color: '#414959', fontSize: '15px' }}>
                Pick one, change the words, and turn it on. Nothing is sent before you do.
              </p>
            </div>
            <button type="button" className="b" onClick={vm.seeAll}>
              See all ready-made ones
            </button>
          </div>
        )}
        {vm.aMine && !vm.noAutos && (
          <div className="c" style={{ overflowX: 'auto' }}>
            <table className="t rows bare" style={{ minWidth: '960px' }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: '50px' }}>
                    On
                  </th>
                  <th scope="col">Automation</th>
                  <th scope="col">Starts when</th>
                  <th scope="col">Sends on</th>
                  <th scope="col" className="r">
                    In progress
                  </th>
                  <th scope="col" className="r">
                    Finished
                  </th>
                  <th scope="col" className="r">
                    Reply rate
                  </th>
                  <th scope="col" className="r">
                    Credits used
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">Copy</th>
                </tr>
              </thead>
              <tbody>
                {vm.autos.map((x, i0) => (
                  <tr key={i0}>
                    <td className="m2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={x.on}
                        aria-label={x.aria}
                        onClick={x.flip}
                        className="sw"
                        style={{ background: x.track, justifyContent: x.side }}
                      >
                        <span style={{ width: '18px', height: '18px', borderRadius: '9px', background: '#FFFFFF' }} />
                      </button>
                    </td>
                    <td className="m1">
                      <button type="button" className="l nm" onClick={x.open} style={{ fontWeight: 600, minHeight: 0 }}>
                        {x.name}
                      </button>
                    </td>
                    <td className="mw gy">{x.trigger}</td>
                    <td className="mx">{x.chans}</td>
                    <td className="r" data-l="In progress">
                      {x.prog}
                    </td>
                    <td className="r mx">{x.done}</td>
                    <td className="r" data-l="Replies">
                      {x.rate}
                    </td>
                    <td className="r mx">{x.used}</td>
                    <td style={{ color: x.tone, fontWeight: 500, whiteSpace: 'nowrap' }}>{x.state}</td>
                    <td className="me">
                      <button type="button" className="b" onClick={x.copy}>
                        Copy
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(vm.aPlays || (vm.aMine && vm.noAutos)) && (
          <>
            <div className="wr slide" style={{ display: vm.aPlays ? undefined : 'none' }}>
              {vm.cats.map((c, i0) => (
                <button
                  key={i0}
                  type="button"
                  className="b"
                  aria-pressed={c.on}
                  onClick={c.pick}
                  style={{ borderColor: c.line, background: c.bg, color: c.ink }}
                >
                  {c.name}
                </button>
              ))}
            </div>
            <div
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 330px), 1fr))', gap: '14px' }}
            >
              {vm.plays.map((p, i0) => (
                <section
                  key={i0}
                  className="c"
                  style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}
                >
                  <div aria-hidden="true" style={{ display: 'flex', gap: '5px' }}>
                    {p.icons.map((k, i1) => (
                      <span
                        key={i1}
                        style={{
                          width: '30px',
                          height: '30px',
                          borderRadius: '8px',
                          background: k.tint,
                          color: k.ink,
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        <svg
                          aria-hidden="true"
                          width={16}
                          height={16}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d={k.icon} />
                        </svg>
                      </span>
                    ))}
                  </div>
                  <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 600, letterSpacing: '-0.01em' }}>{p.name}</h2>
                  <p style={{ margin: 0, color: '#414959', flexGrow: 1 }}>{p.text}</p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                    <span style={{ color: '#5A6272', fontSize: '13px' }}>
                      {p.blocks}
                      {', '}
                      {p.cost}
                    </span>
                    <button type="button" className="b p" onClick={p.use}>
                      Use this
                    </button>
                  </div>
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
