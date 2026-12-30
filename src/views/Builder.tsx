import React from 'react';
import { Steps } from './Steps';
import type { BuilderVM } from '../models/builder';

export function Builder({ vm }: { vm: BuilderVM }) {
  return (
    <div
      data-b="1"
      onPointerMove={vm.move}
      onPointerUp={vm.up}
      style={{ flexGrow: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}
    >
      <div
        className="bhd"
        style={{
          padding: '8px 14px',
          borderBottom: '1px solid #DCE0E7',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '8px 10px',
        }}
      >
        <button type="button" className="b" onClick={vm.goAutos}>
          Back
        </button>
        <input
          className="i"
          aria-label="Automation name"
          value={vm.aName}
          onChange={vm.setAName}
          style={{ flex: '0 1 330px', width: 'auto', fontWeight: 600, fontSize: '16px', borderColor: 'transparent' }}
        />
        <div
          role="group"
          aria-label="View"
          style={{ display: 'flex', background: '#EDF0F5', borderRadius: '9px', padding: '3px', marginRight: 'auto' }}
        >
          {vm.bts.map((t, i0) => (
            <button
              key={i0}
              type="button"
              aria-pressed={t.on}
              onClick={t.pick}
              style={{
                font: 'inherit',
                fontWeight: t.w,
                color: '#161A22',
                background: t.bg,
                border: 0,
                borderRadius: '7px',
                minHeight: '30px',
                padding: '3px 14px',
                cursor: 'pointer',
              }}
            >
              {t.name}
            </button>
          ))}
        </div>
        <span style={{ fontWeight: 500, color: vm.aTone }}>{vm.aState}</span>
        <button type="button" className="b" onClick={vm.test} disabled={vm.noTest}>
          Test with one lead
        </button>
        <button type="button" className="b p" onClick={vm.turn}>
          {vm.turnText}
        </button>
      </div>
      {vm.bB && (
        <div className="row" style={{ flexGrow: 1, display: 'flex', minWidth: 0 }}>
          <Steps vm={vm.phone} />
          <aside
            className={vm.sheet === 'add' ? 'pal open' : 'pal'}
            aria-label="Blocks"
            style={{
              width: '222px',
              flex: 'none',
              boxSizing: 'border-box',
              borderRight: '1px solid #DCE0E7',
              padding: '12px',
              userSelect: 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              background: '#FBFAFD',
            }}
          >
            <div className="mob shd">
              <h2>Add a step</h2>
              <button type="button" className="b" aria-label="Close" onClick={vm.closeSheet}>
                ×
              </button>
            </div>
            <input
              className="i"
              type="search"
              aria-label="Find a block"
              value={vm.kq}
              onChange={vm.setKq}
              placeholder="Find a block"
            />
            <div
              className="pals"
              style={{ display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto', maxHeight: '730px' }}
            >
              {vm.palette.map((g, i0) => (
                <div key={i0} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <strong style={{ fontWeight: 600, fontSize: '13px', color: '#5A6272', padding: '0 4px' }}>{g.name}</strong>
                  {g.items.map((k, i1) => (
                    <button
                      key={i1}
                      type="button"
                      className="blk"
                      aria-label={k.aria}
                      onPointerDown={k.grab}
                      onClick={k.add}
                      style={{
                        font: 'inherit',
                        fontSize: '13px',
                        color: '#161A22',
                        background: '#FFFFFF',
                        border: '1px solid #DCE0E7',
                        borderRadius: '7px',
                        minHeight: '33px',
                        padding: '3px 7px',
                        cursor: 'grab',
                        textAlign: 'left',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        touchAction: 'manipulation',
                      }}
                    >
                      <span
                        style={{
                          width: '23px',
                          height: '23px',
                          borderRadius: '6px',
                          background: k.tint,
                          color: k.ink,
                          display: 'grid',
                          placeItems: 'center',
                          flex: 'none',
                        }}
                      >
                        <svg
                          aria-hidden="true"
                          width={14}
                          height={14}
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
                      <span style={{ flexGrow: 1 }}>{k.name}</span>
                      <span style={{ color: '#5A6272', fontSize: '12px' }}>{k.c}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </aside>
          <section
            aria-label="Canvas"
            className="cvs"
            style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column' }}
          >
            <div className="cvb" style={{ position: 'relative', flexGrow: 1, minHeight: '640px', background: '#F0F2F6' }}>
              <div style={{ position: 'absolute', inset: 0, overflow: 'auto' }}>
                <div
                  data-cv="1"
                  style={{
                    position: 'relative',
                    width: vm.cvP,
                    minWidth: vm.cvW,
                    height: vm.cvH,
                    transform: `scale(${vm.zoom})`,
                    transformOrigin: '0 0',
                    backgroundImage: 'radial-gradient(#C5CCD8 1px, transparent 1px)',
                    backgroundSize: '18px 18px',
                    userSelect: 'none',
                  }}
                >
                  <svg
                    aria-hidden="true"
                    width="100%"
                    height="100%"
                    fill="none"
                    strokeWidth="2"
                    style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}
                  >
                    <path d={vm.wires} stroke="#8B94A5" />
                    <path d={vm.hot} stroke="#08683E" strokeWidth="3" />
                    <path d={vm.loose} stroke="#1B1726" strokeDasharray="5 5" />
                  </svg>
                  {vm.nodes.map((n, i0) => (
                    <div key={i0} style={{ position: 'absolute', left: n.px, top: n.py, width: '230px' }}>
                      <button
                        type="button"
                        onPointerDown={n.grab}
                        onClick={n.pick}
                        aria-pressed={n.on}
                        style={{
                          font: 'inherit',
                          color: '#161A22',
                          width: '230px',
                          height: '64px',
                          boxSizing: 'border-box',
                          background: '#FFFFFF',
                          border: `2px solid ${n.line}`,
                          borderRadius: '11px',
                          padding: '8px 11px',
                          cursor: 'grab',
                          textAlign: 'left',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          touchAction: 'none',
                          boxShadow: '0 1px 3px rgba(27, 23, 38, 0.12)',
                        }}
                      >
                        <span
                          style={{
                            width: '34px',
                            height: '34px',
                            borderRadius: '9px',
                            background: n.tint,
                            color: n.ink,
                            display: 'grid',
                            placeItems: 'center',
                            flex: 'none',
                          }}
                        >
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
                            <path d={n.icon} />
                          </svg>
                        </span>
                        <span style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {n.name}
                          </span>
                          <span
                            style={{
                              fontSize: '13px',
                              color: n.subInk,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {n.sub}
                          </span>
                        </span>
                        {n.hasCnt && (
                          <span
                            title="Leads that reached this block"
                            style={{ fontSize: '13px', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: '#414959' }}
                          >
                            {n.cnt}
                          </span>
                        )}
                      </button>
                      {n.hasC && (
                        <span
                          style={{
                            position: 'absolute',
                            right: '8px',
                            top: '-9px',
                            background: '#1B1726',
                            color: '#FFFFFF',
                            fontSize: '12px',
                            borderRadius: '6px',
                            padding: '0 7px',
                          }}
                        >
                          {n.cT}
                        </span>
                      )}
                      {n.ports.map((p, i1) => (
                        <button
                          key={i1}
                          type="button"
                          aria-label={p.aria}
                          onPointerDown={p.grab}
                          style={{
                            position: 'absolute',
                            left: p.x,
                            top: '52px',
                            width: '44px',
                            height: '24px',
                            marginLeft: '-22px',
                            border: 0,
                            background: 'transparent',
                            padding: 0,
                            cursor: 'crosshair',
                            touchAction: 'none',
                            display: 'grid',
                            placeItems: 'center',
                          }}
                        >
                          <span
                            style={{
                              display: 'block',
                              width: '14px',
                              height: '14px',
                              boxSizing: 'border-box',
                              borderRadius: '9px',
                              background: '#FFFFFF',
                              border: '2px solid #5A6272',
                            }}
                          />
                        </button>
                      ))}
                      {n.two && (
                        <>
                          <span
                            style={{
                              position: 'absolute',
                              left: '66px',
                              top: '68px',
                              fontSize: '13px',
                              fontWeight: 600,
                              color: '#08683E',
                            }}
                          >
                            {n.l1}
                          </span>
                          <span
                            style={{
                              position: 'absolute',
                              right: '68px',
                              top: '68px',
                              fontSize: '13px',
                              fontWeight: 600,
                              color: '#5A6272',
                            }}
                          >
                            {n.l2}
                          </span>
                        </>
                      )}
                    </div>
                  ))}
                  {vm.cuts.map((c, i0) => (
                    <button
                      key={i0}
                      type="button"
                      aria-label="Remove this connection"
                      onClick={c.cut}
                      style={{
                        position: 'absolute',
                        left: c.x,
                        top: c.y,
                        width: '24px',
                        height: '24px',
                        margin: '-12px 0 0 -12px',
                        borderRadius: '12px',
                        border: '1px solid #8B94A5',
                        background: '#FFFFFF',
                        color: '#161A22',
                        font: 'inherit',
                        lineHeight: 1,
                        padding: 0,
                        cursor: 'pointer',
                      }}
                    >
                      ×
                    </button>
                  ))}
                  {vm.blank && (
                    <div
                      style={{
                        position: 'absolute',
                        left: '24px',
                        top: '24px',
                        right: '24px',
                        maxWidth: 'min(620px, calc(100vw - 48px))',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                        userSelect: 'text',
                      }}
                    >
                      <h2 style={{ margin: '0 0 4px', fontSize: '22px', fontWeight: 600, letterSpacing: '-0.02em' }}>
                        Tell the assistant, drag a block, or start from one of these
                      </h2>
                      {vm.bplays.map((x, i0) => (
                        <button
                          key={i0}
                          type="button"
                          className="b"
                          onClick={x.use}
                          style={{ whiteSpace: 'normal', textAlign: 'left', padding: '13px 16px', borderRadius: '10px' }}
                        >
                          <span style={{ display: 'block', fontWeight: 600, fontSize: '15px' }}>{x.name}</span>
                          <span style={{ display: 'block', fontWeight: 400, color: '#414959' }}>{x.text}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div
              style={{
                borderTop: '1px solid #DCE0E7',
                padding: '8px 14px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <strong style={{ fontWeight: 600 }}>{vm.costText}</strong>
              <span style={{ color: '#5A6272', marginRight: 'auto' }}>{vm.costMore}</span>
              <button type="button" className="b" onClick={vm.undo} disabled={vm.noUndo}>
                Undo
              </button>
              <button type="button" className="b" onClick={vm.arrange} disabled={vm.noTest}>
                Tidy up
              </button>
              <button type="button" className="b" aria-label="Zoom out" onClick={vm.zOut} style={{ padding: '4px 12px' }}>
                −
              </button>
              <span style={{ minWidth: '42px', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{vm.zText}</span>
              <button type="button" className="b" aria-label="Zoom in" onClick={vm.zIn} style={{ padding: '4px 12px' }}>
                +
              </button>
            </div>
          </section>
          <aside
            className={vm.sheet === 'block' ? 'ins bp open' : 'ins bp'}
            aria-label="Panel"
            style={{
              width: '328px',
              flex: 'none',
              boxSizing: 'border-box',
              borderLeft: '1px solid #DCE0E7',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              role="group"
              aria-label="Panel view"
              style={{ display: 'flex', gap: '20px', padding: '4px 18px 0', borderBottom: '1px solid #DCE0E7' }}
            >
              {vm.sides.map((t, i0) => (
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
              <button type="button" className="b mob x1" aria-label="Close" onClick={vm.closeSheet}>
                ×
              </button>
            </div>
            <div style={{ padding: '16px 18px 24px', display: 'flex', flexDirection: 'column', gap: '16px', flexGrow: 1 }}>
              {vm.sB && (
                <>
                  {vm.hasLog && (
                    <section
                      style={{
                        background: '#E9F7EF',
                        borderRadius: '10px',
                        padding: '14px 16px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontWeight: 600 }}>{vm.logTitle}</strong>
                        <button
                          type="button"
                          className="l"
                          onClick={vm.closeLog}
                          style={{ minHeight: 0, padding: 0, color: '#3A2FB8' }}
                        >
                          Close
                        </button>
                      </div>
                      <ol
                        aria-live="polite"
                        style={{ margin: 0, padding: '0 0 0 20px', display: 'flex', flexDirection: 'column', gap: '4px' }}
                      >
                        {vm.log.map((g, i0) => (
                          <li key={i0}>{g}</li>
                        ))}
                      </ol>
                    </section>
                  )}
                  {vm.hasSel && (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '11px' }}>
                        <span
                          style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '9px',
                            background: vm.sTint,
                            color: vm.sInk,
                            display: 'grid',
                            placeItems: 'center',
                            flex: 'none',
                          }}
                        >
                          <svg
                            aria-hidden="true"
                            width={19}
                            height={19}
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d={vm.sIcon} />
                          </svg>
                        </span>
                        <div>
                          <h2
                            style={{ margin: 0, fontSize: '17px', fontWeight: 600, letterSpacing: '-0.01em', lineHeight: '1.25' }}
                          >
                            {vm.sName}
                          </h2>
                          <span style={{ color: '#5A6272' }}>{vm.sCost}</span>
                        </div>
                      </div>
                      {vm.sFields.map((f, i0) => (
                        <div key={i0} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <label htmlFor={f.id} style={{ fontWeight: 600 }}>
                            {f.name}
                          </label>
                          {f.isText && <input id={f.id} className="i" value={f.val} onChange={f.set} />}
                          {f.isArea && (
                            <textarea
                              id={f.id}
                              className="i"
                              rows={9}
                              value={f.val}
                              onChange={f.set}
                              style={{ resize: 'vertical', lineHeight: '1.5' }}
                            />
                          )}
                          {f.isOpts && (
                            <div className="wr">
                              {f.opts.map((o, i1) => (
                                <button
                                  key={i1}
                                  type="button"
                                  className="b"
                                  aria-pressed={o.on}
                                  onClick={o.pick}
                                  style={{ borderColor: o.line, background: o.bg, whiteSpace: 'normal', textAlign: 'left' }}
                                >
                                  {o.name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                      {vm.canRe && (
                        <button type="button" className="b" onClick={vm.rewrite} style={{ alignSelf: 'flex-start' }}>
                          {'Rewrite with AI '}
                          <span className="cr">1 credit</span>
                        </button>
                      )}
                      {vm.sHasNote && (
                        <p
                          style={{
                            margin: 0,
                            color: '#414959',
                            background: '#F5F3FA',
                            borderRadius: '8px',
                            padding: '10px 12px',
                          }}
                        >
                          {vm.sNote}
                        </p>
                      )}
                      {vm.sOuts.map((o, i0) => (
                        <div key={i0} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <strong style={{ fontWeight: 600 }}>{o.name}</strong>
                          <div className="wr">
                            {o.to.map((t, i1) => (
                              <button
                                key={i1}
                                type="button"
                                className="b"
                                aria-pressed={t.on}
                                onClick={t.pick}
                                style={{ borderColor: t.line, background: t.bg }}
                              >
                                {t.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                      <div className="wr" style={{ borderTop: '1px solid #E4E7ED', paddingTop: '14px' }}>
                        <button type="button" className="b" onClick={vm.sCopy}>
                          Duplicate
                        </button>
                        <button type="button" className="b" onClick={vm.sDel}>
                          Delete
                        </button>
                        <button type="button" className="b p mob me" onClick={vm.closeSheet}>
                          Done
                        </button>
                      </div>
                    </>
                  )}
                  {vm.noSel && (
                    <p style={{ margin: 0, color: '#5A6272' }}>
                      Pick a block to change what it does.{' '}
                      <span className="dt">To connect two blocks, drag from the dot under one onto the other.</span>
                    </p>
                  )}
                </>
              )}
              {vm.sA && (
                <>
                  {vm.noChat && (
                    <p style={{ margin: 0, fontSize: '16px' }}>
                      Tell me what to build or change. I edit the <span className="dt">canvas</span>
                      <span className="mob">steps</span>, and you can undo anything.
                    </p>
                  )}
                  <div aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                    {vm.chat.map((c, i0) => (
                      <p
                        key={i0}
                        style={{
                          margin: 0,
                          alignSelf: c.side,
                          background: c.bg,
                          borderRadius: '11px',
                          padding: '10px 13px',
                          maxWidth: '92%',
                          boxSizing: 'border-box',
                        }}
                      >
                        {c.text}
                      </p>
                    ))}
                  </div>
                  <div
                    style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '7px', alignItems: 'flex-start' }}
                  >
                    {vm.asks.map((x, i0) => (
                      <button
                        key={i0}
                        type="button"
                        className="b"
                        onClick={x.go}
                        style={{ whiteSpace: 'normal', textAlign: 'left' }}
                      >
                        {x.name}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={vm.chatGo} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <textarea
                      className="i"
                      aria-label="Message the assistant"
                      rows={3}
                      value={vm.prompt}
                      onChange={vm.setPrompt}
                      placeholder="Add a call if they do not reply"
                      style={{ resize: 'vertical' }}
                    />
                    <button type="submit" className="b p">
                      Send
                    </button>
                  </form>
                </>
              )}
              {vm.sC && (
                <>
                  {vm.hasIss && (
                    <section style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Needs fixing</h2>
                      {vm.issues.map((x, i0) => (
                        <div
                          key={i0}
                          style={{
                            background: '#FFF3DB',
                            borderRadius: '9px',
                            padding: '9px 12px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                          }}
                        >
                          <span style={{ flexGrow: 1, color: '#6B4100' }}>{x.text}</span>
                          <button type="button" className="b" onClick={x.go}>
                            {x.btn}
                          </button>
                        </div>
                      ))}
                    </section>
                  )}
                  {vm.noIss && (
                    <p style={{ margin: 0, background: '#E9F7EF', borderRadius: '9px', padding: '12px 14px' }}>
                      Everything is connected and ready to run.
                    </p>
                  )}
                  {vm.hasTips && (
                    <section style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Ways to improve it</h2>
                      {vm.tips.map((x, i0) => (
                        <div
                          key={i0}
                          style={{
                            background: '#F5F3FA',
                            borderRadius: '9px',
                            padding: '11px 13px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                            alignItems: 'flex-start',
                          }}
                        >
                          <span>{x.why}</span>
                          <button type="button" className="b" onClick={x.go}>
                            {x.btn}
                          </button>
                        </div>
                      ))}
                    </section>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      )}
      {vm.bR && (
        <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {vm.anyRuns && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px 48px' }}>
                {vm.rTot.map((x, i0) => (
                  <div key={i0}>
                    <div className="big">{x.n}</div>
                    <span style={{ color: '#5A6272' }}>{x.k}</span>
                  </div>
                ))}
              </div>
              <div className="c" style={{ overflowX: 'auto' }}>
                <table className="t rows bare" style={{ minWidth: '700px' }}>
                  <thead>
                    <tr>
                      <th scope="col">Lead</th>
                      <th scope="col">Started</th>
                      <th scope="col">Now at</th>
                      <th scope="col">Result</th>
                      <th scope="col" className="r">
                        Credits
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {vm.runs.map((r, i0) => (
                      <tr key={i0}>
                        <td className="m1">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 600 }}>
                            <span
                              aria-hidden="true"
                              className="av"
                              style={{ background: r.abg, color: '#1B1726', borderRadius: r.rad }}
                            >
                              {r.ini}
                            </span>
                            {r.name}
                          </div>
                        </td>
                        <td className="gy ml2">{r.at}</td>
                        <td>{r.step}</td>
                        <td className="m2" style={{ color: r.tone, fontWeight: 500 }}>
                          {r.res}
                        </td>
                        <td className="r me" data-l="Credits">
                          {r.c}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {vm.noRuns && (
            <p style={{ margin: 0, padding: '48px 0', textAlign: 'center', fontSize: '16px', color: '#5A6272' }}>
              No lead has gone through yet. Turn it on, or test it with one lead.
            </p>
          )}
        </div>
      )}
      {vm.bS && (
        <div style={{ background: '#F5F3FA', flexGrow: 1, padding: '24px' }}>
          <div className="c" style={{ maxWidth: '720px', margin: '0 auto' }}>
            <div className="rl">
              <div>
                <strong>Send only between</strong>
                <span>In the lead’s own time zone.</span>
              </div>
              <div className="wr">
                <select className="i" aria-label="Start time" value={vm.R.from} onChange={vm.setFrom} style={{ width: '100px' }}>
                  <option value="07:00">07:00</option>
                  <option value="08:00">08:00</option>
                  <option value="09:00">09:00</option>
                  <option value="10:00">10:00</option>
                </select>
                <select className="i" aria-label="End time" value={vm.R.to} onChange={vm.setTo} style={{ width: '100px' }}>
                  <option value="16:00">16:00</option>
                  <option value="17:00">17:00</option>
                  <option value="18:00">18:00</option>
                  <option value="20:00">20:00</option>
                </select>
              </div>
            </div>
            <div className="rl">
              <div>
                <strong>Weekdays only</strong>
                <span>Nothing goes out on Saturday or Sunday.</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={vm.R.wk}
                aria-label="Weekdays only"
                onClick={vm.swW}
                className="sw"
                style={{ background: vm.wkT, justifyContent: vm.wkJ }}
              >
                <span style={{ width: '18px', height: '18px', borderRadius: '9px', background: '#FFFFFF' }} />
              </button>
            </div>
            <div className="rl">
              <div>
                <strong>Stop when they reply</strong>
                <span>Moves the conversation to your inbox.</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={vm.R.stop}
                aria-label="Stop when they reply"
                onClick={vm.swS}
                className="sw"
                style={{ background: vm.stopT, justifyContent: vm.stopJ }}
              >
                <span style={{ width: '18px', height: '18px', borderRadius: '9px', background: '#FFFFFF' }} />
              </button>
            </div>
            <div className="rl">
              <div>
                <strong>New leads a day</strong>
                <span>Starting slowly keeps your emails out of spam.</span>
              </div>
              <select className="i" aria-label="New leads a day" value={vm.R.cap} onChange={vm.setCap} style={{ width: '120px' }}>
                <option value="20">20</option>
                <option value="50">50</option>
                <option value="100">100</option>
                <option value="200">200</option>
              </select>
            </div>
            <div className="rl">
              <div>
                <strong>Most credits a day</strong>
                <span>It pauses when it reaches this, and tells you.</span>
              </div>
              <select
                className="i"
                aria-label="Most credits a day"
                value={vm.R.budget}
                onChange={vm.setBud}
                style={{ width: '120px' }}
              >
                <option value="50">50</option>
                <option value="100">100</option>
                <option value="200">200</option>
                <option value="500">500</option>
              </select>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
