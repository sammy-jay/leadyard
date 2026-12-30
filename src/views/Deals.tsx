import React from 'react';
import { Empty } from './Empty';
import type { DealsVM } from '../models/deals';

export function Deals({ vm }: { vm: DealsVM }) {
  return (
    <>
      <section className="band">
        <div>
          <h1>Deals</h1>
          <p className="dt">
            People who said yes to talking. Move each one along until it is won. Drag a card, or use its button.
          </p>
        </div>
      </section>
      <div style={{ background: '#F7F7FA', flexGrow: 1, padding: '20px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div style={{ display: vm.noDeals ? 'none' : 'flex', flexWrap: 'wrap', gap: '12px 44px' }}>
          <div>
            <div className="big">{vm.dOpen}</div>
            <span style={{ color: '#5A6272' }}>open</span>
          </div>
          <div>
            <div className="big" style={{ color: '#08683E' }}>
              {vm.dWon}
            </div>
            <span style={{ color: '#5A6272' }}>won</span>
          </div>
          {vm.canAdd && !vm.noDeals && (
            <button type="button" className="b p" onClick={vm.add} style={{ marginLeft: 'auto', alignSelf: 'center' }}>
              New deal
            </button>
          )}
        </div>
        {vm.noDeals && (
          <section className="c">
            <Empty {...vm.start} />
          </section>
        )}
        <div style={{ overflowX: 'auto', flexGrow: 1, display: vm.noDeals ? 'none' : 'flex' }}>
          <div
            className="stg"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
              gap: '12px',
              minWidth: '1080px',
              flexGrow: 1,
            }}
          >
            {vm.stages.map((g, i0) => (
              <section
                key={i0}
                aria-label={g.name}
                onDragOver={g.over}
                onDrop={g.drop}
                style={{
                  background: g.bg,
                  borderRadius: '14px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  minHeight: '380px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <strong style={{ fontWeight: 600 }}>
                    {g.name} <span style={{ fontWeight: 400, color: '#5A6272' }}>{g.n}</span>
                  </strong>
                  <span style={{ color: '#414959', fontVariantNumeric: 'tabular-nums' }}>{g.sum}</span>
                </div>
                {g.deals.map((d, i1) => (
                  <article
                    key={i1}
                    draggable="true"
                    className="deal"
                    onDragStart={d.drag}
                    style={{
                      background: '#FFFFFF',
                      borderRadius: '12px',
                      padding: '13px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '9px',
                      cursor: 'grab',
                      boxShadow: '0 1px 2px rgba(27, 23, 38, 0.1)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '9px', fontWeight: 600 }}>
                      <span
                        aria-hidden="true"
                        className="av"
                        style={{ background: d.abg, color: '#1B1726', borderRadius: d.rad }}
                      >
                        {d.ini}
                      </span>
                      {d.name}
                    </div>
                    <button
                      type="button"
                      className="l"
                      title="Change the value"
                      onClick={d.setVal}
                      style={{
                        alignSelf: 'flex-start',
                        minHeight: 0,
                        padding: 0,
                        lineHeight: 'inherit',
                        fontSize: '17px',
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {d.val}
                    </button>
                    <div style={{ fontSize: '13px', color: d.tone }}>{d.next}</div>
                    <div className="wr">
                      {d.hasFwd && (
                        <button type="button" className="b s" onClick={d.fwd}>
                          {d.fText}
                        </button>
                      )}
                      {d.canLose && (
                        <button type="button" className="b s" onClick={d.lose}>
                          Lost
                        </button>
                      )}
                    </div>
                  </article>
                ))}
                {g.none && (
                  <span className="dt" style={{ color: '#5A6272', padding: '8px 2px' }}>
                    Drop a deal here
                  </span>
                )}
              </section>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
