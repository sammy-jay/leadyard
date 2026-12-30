import React from 'react';
import { Empty } from './Empty';
import type { InboxVM } from '../models/inbox';

export function Inbox({ vm }: { vm: InboxVM }) {
  return (
    <>
      <section className="band">
        <div>
          <h1>Inbox</h1>
          <p className="dt">
            Every reply from email, WhatsApp, TikTok and Instagram. AI reads each one and drafts an answer for you to check.
          </p>
        </div>
      </section>
      <div
        className={'row' + (vm.iAny ? ' two' : '') + (vm.picked ? ' picked' : '')}
        style={{ flexGrow: 1, display: 'flex', minWidth: 0 }}
      >
        <section
          hidden={vm.noConvs}
          className="lst"
          aria-label="Conversations"
          style={{ width: '316px', flex: 'none', boxSizing: 'border-box', borderRight: '1px solid #DCE0E7' }}
        >
          <div className="wr slide" style={{ padding: '12px 14px' }}>
            {vm.ifs.map((c, i0) => (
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
          {vm.convs.map((x, i0) => (
            <button
              key={i0}
              type="button"
              className="l"
              onClick={x.pick}
              aria-pressed={x.on}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                background: x.bg,
                borderTop: '1px solid #E4E7ED',
                padding: '12px 14px',
                display: 'flex',
                gap: '10px',
              }}
            >
              <span aria-hidden="true" className="av" style={{ background: x.abg, color: '#1B1726', borderRadius: x.rad }}>
                {x.ini}
              </span>
              <span style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ fontWeight: x.fw }}>{x.who}</span>
                  <span style={{ fontSize: '13px', color: '#5A6272', whiteSpace: 'nowrap' }}>{x.time}</span>
                </span>
                <span style={{ color: '#414959', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {x.last}
                </span>
                <span style={{ display: 'flex', gap: '8px', fontSize: '13px', alignItems: 'center' }}>
                  <span style={{ background: x.wbg, color: x.wink, borderRadius: '6px', padding: '1px 7px', fontWeight: 500 }}>
                    {x.want}
                  </span>
                  <span style={{ color: '#5A6272' }}>{x.ch}</span>
                </span>
              </span>
            </button>
          ))}
        </section>
        {vm.iNone && (
          <div style={{ flex: '1 1 0' }}>
            <Empty {...vm.start!} />
          </div>
        )}
        {vm.iAny && (
          <>
            <section aria-label="Conversation" style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <div
                style={{
                  padding: '12px 22px',
                  borderBottom: '1px solid #E4E7ED',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <button type="button" className="b mob" onClick={vm.back}>
                  Back
                </button>
                <span
                  aria-hidden="true"
                  className="av"
                  style={{ background: vm.cm.abg, color: '#1B1726', borderRadius: vm.cm.rad }}
                >
                  {vm.cm.ini}
                </span>
                <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 600 }}>{vm.cm.who}</h2>
                <span style={{ color: '#5A6272', marginRight: 'auto' }}>{vm.cm.ch}</span>
                <button type="button" className="b" onClick={vm.toBook}>
                  Offer times
                </button>
                <button type="button" className="b" onClick={vm.toDeal}>
                  Open deal
                </button>
                <button type="button" className="b" onClick={vm.toTask}>
                  Add task
                </button>
              </div>
              <div
                style={{
                  flexGrow: 1,
                  padding: '22px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                  background: '#FBFAFD',
                }}
              >
                {vm.cm.msgs.map((m, i0) => (
                  <div
                    key={i0}
                    style={{
                      alignSelf: m.side,
                      maxWidth: 'min(460px, 88%)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <span style={{ fontSize: '13px', color: '#5A6272' }}>{m.by}</span>
                    <p style={{ margin: 0, background: m.bg, borderRadius: '12px', padding: '11px 15px' }}>{m.text}</p>
                  </div>
                ))}
              </div>
              {vm.iStop && (
                <p style={{ margin: 0, padding: '18px 22px', background: '#FFE1E1', color: '#7E1C1C' }}>
                  They asked you to stop. Every channel is blocked for this lead.
                </p>
              )}
              {vm.iCan && (
                <div
                  style={{
                    borderTop: '1px solid #DCE0E7',
                    padding: '14px 22px 20px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                    <label htmlFor="rp" style={{ fontWeight: 600 }}>
                      Your reply
                    </label>
                    {vm.isAi && <span style={{ color: '#4A3CC4', fontWeight: 500 }}>Written by AI, check before sending</span>}
                  </div>
                  <textarea
                    id="rp"
                    className="i"
                    rows={4}
                    value={vm.rep}
                    onChange={vm.setRep}
                    placeholder="Write a reply"
                    style={{ resize: 'vertical', lineHeight: '1.5' }}
                  />
                  <div className="wr">
                    <button type="button" className="b p" onClick={vm.send}>
                      {vm.sendText}
                    </button>
                    <button type="button" className="b" onClick={vm.short}>
                      Shorter
                    </button>
                  </div>
                </div>
              )}
            </section>
            <aside
              className="ins"
              aria-label="About this lead"
              style={{
                width: '262px',
                flex: 'none',
                boxSizing: 'border-box',
                borderLeft: '1px solid #DCE0E7',
                padding: '18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '18px',
              }}
            >
              <section
                style={{
                  background: '#EFE9FF',
                  borderRadius: '10px',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <strong style={{ fontWeight: 600 }}>In short</strong>
                <span>{vm.cm.sum}</span>
                <span
                  style={{
                    alignSelf: 'flex-start',
                    background: vm.cm.wbg,
                    color: vm.cm.wink,
                    borderRadius: '6px',
                    padding: '2px 8px',
                    fontWeight: 500,
                  }}
                >
                  {vm.cm.want}
                </span>
              </section>
              <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '84px minmax(0, 1fr)', gap: '8px' }}>
                <dt style={{ color: '#5A6272' }}>Status</dt>
                <dd style={{ margin: 0 }}>{vm.cm.status}</dd>
                <dt style={{ color: '#5A6272' }}>List</dt>
                <dd style={{ margin: 0 }}>{vm.cm.list}</dd>
                <dt style={{ color: '#5A6272' }}>Automation</dt>
                <dd style={{ margin: 0 }}>{vm.cm.auto}</dd>
              </dl>
            </aside>
          </>
        )}
      </div>
    </>
  );
}
