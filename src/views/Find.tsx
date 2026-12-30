import React from 'react';
import { Empty, Waiting } from './Empty';
import { Pick } from './Pick';
import type { FindVM } from '../models/find';

export function Find({ vm }: { vm: FindVM }) {
  return (
    <>
      <section className="band">
        <div>
          <h1>Find leads</h1>
          {vm.isWeb ? (
            <form className="qb" onSubmit={vm.scan}>
              <textarea
                className="i"
                aria-label="Websites, one per line"
                rows={3}
                value={vm.urls}
                onChange={vm.setUrls}
                placeholder={'Web addresses, one per line. For example:\ncedarhomes.com'}
              />
              <button type="submit" className="b p" disabled={vm.busy}>
                Pull contacts
              </button>
            </form>
          ) : (
            <form className="qb" role="search" onSubmit={vm.askAi}>
              <input
                className="i"
                aria-label="Describe who you are looking for"
                value={vm.q}
                onChange={vm.setQ}
                placeholder={vm.hint}
                disabled={!vm.canSearch}
              />
              <button type="submit" className="b p" disabled={vm.busy || !vm.canSearch}>
                Search
              </button>
            </form>
          )}
          {vm.cost && vm.canSearch && <p>{vm.cost}</p>}
          {vm.quick.length > 0 && (
            <div className="wr slide" style={{ paddingTop: '10px' }}>
              {vm.quick.map((x, i0) => (
                <button key={i0} type="button" className="qk" onClick={x.go}>
                  {x.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
      <div
        style={{
          borderBottom: '1px solid #DCE0E7',
          padding: '6px 20px 0',
          display: 'flex',
          flexWrap: 'wrap-reverse',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0 20px',
        }}
      >
        <div className="tabs" role="group" aria-label="Lead type" style={{ display: 'flex', gap: '22px', overflowX: 'auto' }}>
          {vm.types.map((t, i0) => (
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
              {t.name}
            </button>
          ))}
        </div>
        <div className="wr dt" style={{ paddingBottom: '5px' }}>
          <button type="button" className="b" aria-expanded={vm.pIcp} onClick={vm.tIcp}>
            My ideal customer
          </button>
          <button type="button" className="b" aria-expanded={vm.pSaved} onClick={vm.tSaved}>
            Saved searches
          </button>
        </div>
      </div>
      {vm.pIcp && (
        <section aria-label="Ideal customer" className="pan">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <div>
              <strong style={{ fontWeight: 600, fontSize: '16px' }}>Your ideal customer</strong>
              <div style={{ color: '#414959' }}>Change these and every fit score updates.</div>
            </div>
            <button type="button" className="b" onClick={vm.closeP}>
              Done
            </button>
          </div>
          <div className="wr">
            <span className="wl">Industry</span>
            <Pick chips={vm.icpInd} more={vm.indMore} add={vm.addInd} label="More industries" />
          </div>
          <div className="wr">
            <span className="wl">City</span>
            <Pick chips={vm.icpCity} more={vm.cityMore} add={vm.addCity} label="More cities" />
          </div>
          <div className="wr">
            <span className="wl">Level</span>
            <Pick chips={vm.icpLevel} />
          </div>
        </section>
      )}
      {vm.pSaved && (
        <section aria-label="Saved searches" className="pan">
          <form onSubmit={vm.addSearch} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <label htmlFor="sn" style={{ fontWeight: 600 }}>
              Save the current filters as
            </label>
            <input
              id="sn"
              className="i"
              value={vm.sname}
              onChange={vm.setSname}
              placeholder="Search name"
              style={{ width: '220px' }}
            />
            <button type="submit" className="b p">
              Save search
            </button>
            <button type="button" className="b" onClick={vm.closeP} style={{ marginLeft: 'auto' }}>
              Close
            </button>
          </form>
          {vm.searches.map((x, i0) => (
            <div
              key={i0}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '8px 14px',
                background: '#FFFFFF',
                borderRadius: '8px',
                padding: '7px 12px',
              }}
            >
              <strong style={{ fontWeight: 600 }}>{x.name}</strong>
              <span style={{ color: '#5A6272', flexGrow: 1 }}>{x.type}</span>
              <button type="button" className="b" aria-pressed={x.on} onClick={x.alert}>
                {x.bell}
              </button>
              <button type="button" className="b" onClick={x.load}>
                Open
              </button>
            </div>
          ))}
          {vm.noSearches && <p style={{ margin: 0, color: '#414959' }}>Saved searches can tell you when a new lead matches.</p>}
        </section>
      )}
      <div className="row" style={{ flexGrow: 1, display: 'flex', minWidth: 0 }}>
        <aside
          className={`fil ${vm.filOpen}`}
          aria-label="Filters"
          style={{
            width: '232px',
            flex: 'none',
            boxSizing: 'border-box',
            borderRight: '1px solid #DCE0E7',
            padding: '12px 14px 24px',
            display: 'flex',
            flexDirection: 'column',
            background: '#FBFAFD',
          }}
        >
          <div className="mob shd">
            <h2>Filters</h2>
            <button type="button" className="b" aria-label="Close filters" onClick={vm.flipFil}>
              ×
            </button>
            <button type="button" className="b" onClick={vm.fromFil('icp')}>
              My ideal customer
            </button>
            <button type="button" className="b" onClick={vm.fromFil('saved')}>
              Saved searches
            </button>
          </div>
          <h2 className="dt fh">Filters</h2>
          <input
            className="i"
            type="search"
            aria-label="Find a filter"
            value={vm.fq}
            onChange={vm.setFq}
            placeholder="Find a filter"
            style={{ marginBottom: '6px' }}
          />
          {vm.groups.map((g, i0) => (
            <div key={i0} role="group" aria-label={g.name} style={{ borderBottom: '1px solid #E4E7ED', padding: '2px 0' }}>
              <button
                type="button"
                className="l"
                aria-expanded={g.open}
                onClick={g.flip}
                style={{ width: '100%', minHeight: '36px', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}
              >
                <span style={{ flexGrow: 1 }}>{g.name}</span>
                {g.badge && (
                  <span
                    style={{ background: '#1B1726', color: '#FFFFFF', fontSize: '12px', borderRadius: '9px', padding: '0 7px' }}
                  >
                    {g.badge}
                  </span>
                )}
                <svg
                  aria-hidden="true"
                  width={14}
                  height={14}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#5A6272"
                  strokeWidth="2.500"
                  style={{ transform: g.turn }}
                >
                  <path d="M5 9l7 7 7-7" />
                </svg>
              </button>
              {g.opts.map((o, i1) => (
                <div key={i1} style={{ display: 'flex', alignItems: 'center', gap: '6px', minHeight: '29px' }}>
                  <label
                    style={{
                      flex: '1 1 0',
                      minWidth: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                      textDecoration: o.deco,
                    }}
                  >
                    <input type="checkbox" className="k" checked={o.on} onChange={o.flip} />
                    {o.name}
                  </label>
                  <span style={{ color: '#5A6272', fontSize: '12px', fontVariantNumeric: 'tabular-nums' }}>{o.n}</span>
                  <button
                    hidden={!o.canNot}
                    type="button"
                    aria-label={o.naria}
                    title={o.naria}
                    aria-pressed={o.not}
                    onClick={o.no}
                    style={{
                      font: 'inherit',
                      fontSize: '12px',
                      border: 0,
                      borderRadius: '5px',
                      padding: '3px 5px',
                      cursor: 'pointer',
                      background: o.nbg,
                      color: o.nink,
                    }}
                  >
                    Not
                  </button>
                </div>
              ))}
              {g.more.length > 0 && (
                <select
                  className="i"
                  aria-label={'More choices for ' + g.name}
                  value=""
                  onChange={(e) => g.add(e.target.value)}
                  style={{ margin: '4px 0 8px', fontSize: '13px' }}
                >
                  <option value="">{g.k === 'city' ? 'More cities' : 'More industries'}</option>
                  {g.more.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              )}
            </div>
          ))}
          <div className="mob sft">
            <button type="button" className="b p" onClick={vm.flipFil}>
              {vm.showN}
            </button>
            {vm.hasChips && (
              <button type="button" className="b" onClick={vm.clearF}>
                Clear all
              </button>
            )}
          </div>
        </aside>
        <section aria-label="Results" style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          {vm.title && (
            <div className="rh">
              <h2>{vm.title}</h2>
              <span>
                {vm.from}
                {vm.credit && (
                  <>
                    {' '}
                    <a href={vm.credit} target="_blank" rel="noreferrer">
                      About this data
                    </a>
                  </>
                )}
              </span>
              {vm.changed && (
                <button type="button" className="b p" onClick={vm.look} disabled={vm.busy}>
                  Search again with these filters
                </button>
              )}
            </div>
          )}
          <div
            hidden={vm.blank && !vm.hasChips}
            className={vm.anySel ? 'bar picked' : 'bar'}
            style={{
              padding: '9px 14px',
              minHeight: '54px',
              boxSizing: 'border-box',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '8px',
              background: vm.barBg,
            }}
          >
            <button type="button" className="b mob" onClick={vm.flipFil}>
              Filters {vm.chips.length > 0 && <b className="ct">{vm.chips.length}</b>}
            </button>
            {vm.noSel && (
              <>
                <div
                  role="group"
                  aria-label="Which leads"
                  hidden={!vm.has}
                  style={{ display: 'flex', background: '#EDF0F5', borderRadius: '9px', padding: '3px' }}
                >
                  {vm.rtabs.map((t, i0) => (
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
                        padding: '3px 12px',
                        cursor: 'pointer',
                      }}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
                {vm.chips.map((c, i0) => (
                  <button
                    key={i0}
                    type="button"
                    aria-label={c.aria}
                    onClick={c.cut}
                    style={{
                      font: 'inherit',
                      fontSize: '13px',
                      border: 0,
                      borderRadius: '6px',
                      minHeight: '28px',
                      padding: '3px 9px',
                      cursor: 'pointer',
                      background: c.bg,
                      color: c.ink,
                    }}
                  >
                    {c.name}
                    {' ×'}
                  </button>
                ))}
                {vm.hasChips && (
                  <button type="button" className="l" onClick={vm.clearF} style={{ color: '#3A2FB8' }}>
                    Clear all
                  </button>
                )}
                <div
                  role="group"
                  aria-label="Layout"
                  className="dt"
                  hidden={!vm.has}
                  style={{ marginLeft: 'auto', display: 'flex', gap: '6px' }}
                >
                  <button type="button" className="b" aria-pressed={vm.fCards} onClick={vm.flipCards}>
                    {vm.cardText}
                  </button>
                  <button type="button" className="b" aria-expanded={vm.pCols} onClick={vm.tCols}>
                    Columns
                  </button>
                </div>
              </>
            )}
            {vm.anySel && (
              <>
                <strong style={{ fontWeight: 600 }}>{vm.selText}</strong>
                <button type="button" className="l" onClick={vm.unsel} style={{ color: '#3A2FB8', marginRight: 'auto' }}>
                  Clear
                </button>
                <button type="button" className="b" onClick={vm.bEmail}>
                  {'Emails '}
                  <span className="cr">{vm.cEmail}</span>
                </button>
                <button type="button" className="b" onClick={vm.bPhone}>
                  {'Phones '}
                  <span className="cr">{vm.cPhone}</span>
                </button>
                <button type="button" className="b" onClick={vm.bRes}>
                  {'Research '}
                  <span className="cr">{vm.cRes}</span>
                </button>
                <button type="button" className="b" onClick={vm.csv}>
                  Export
                </button>
                <button type="button" className="b" onClick={vm.bAuto}>
                  Automate
                </button>
                <button type="button" className="b p" aria-expanded={vm.pSave} onClick={vm.tSave}>
                  Save to list
                </button>
              </>
            )}
          </div>
          {vm.pSave && (
            <form className="pan low" onSubmit={vm.save} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
              <label htmlFor="ln" style={{ fontWeight: 600 }}>
                List name
              </label>
              <input id="ln" className="i" value={vm.listName} onChange={vm.setListName} style={{ width: '210px' }} />
              {vm.pickLists.map((x, i0) => (
                <button key={i0} type="button" className="b" onClick={x.pick}>
                  {x.name}
                </button>
              ))}
              <button type="submit" className="b p">
                {vm.saveText}
              </button>
            </form>
          )}
          {vm.pCols && (
            <div className="pan" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: '6px 18px' }}>
              {vm.colOpts.map((c, i0) => (
                <label
                  key={i0}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', minHeight: '30px', cursor: 'pointer' }}
                >
                  <input type="checkbox" className="k" checked={c.on} onChange={c.flip} />
                  {c.name}
                </label>
              ))}
            </div>
          )}
          {vm.fCards && (
            <div
              style={{
                background: '#F7F7FA',
                padding: '16px',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
                gap: '14px',
              }}
            >
              {vm.rows.map((r, i0) => (
                <article
                  key={i0}
                  className="c"
                  style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '11px' }}>
                    <span aria-hidden="true" className="av" style={{ background: r.abg, color: '#1B1726', borderRadius: r.rad }}>
                      {r.ini}
                    </span>
                    <div style={{ flex: '1 1 0', minWidth: 0 }}>
                      <button
                        type="button"
                        className="l"
                        onClick={r.open}
                        style={{ fontWeight: 600, fontSize: '16px', minHeight: 0, padding: 0 }}
                      >
                        {r.name}
                      </button>
                      <div style={{ color: '#5A6272', fontSize: '13px' }}>{r.sub}</div>
                    </div>
                    <input type="checkbox" className="k" aria-label={r.aria} checked={r.on} onChange={r.flip} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span className="big">{r.score}</span>
                    <span aria-hidden="true" style={{ flexGrow: 1, height: '9px', borderRadius: '5px', background: '#EDE9F5' }}>
                      <span
                        style={{ display: 'block', height: '9px', borderRadius: '5px', width: `${r.score}%`, background: r.bar }}
                      />
                    </span>
                  </div>
                  <p style={{ margin: 0, flexGrow: 1 }}>{r.reason}</p>
                  <div className="wr">
                    <button type="button" className="b s" onClick={r.open}>
                      Look closer
                    </button>
                    <button type="button" className="b s" onClick={r.write}>
                      Write
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
          {vm.fTable && !vm.blank && !vm.empty && !(vm.busy && !vm.rows.length) && (
            <div style={{ overflowX: 'auto' }}>
              <table className="t rows" style={{ minWidth: '980px' }}>
                <thead>
                  <tr>
                    <th scope="col" className="ck" style={{ width: '18px' }}>
                      <input
                        type="checkbox"
                        className="k"
                        aria-label="Pick everyone on this page"
                        checked={vm.pageAll}
                        onChange={vm.flipPage}
                      />
                    </th>
                    {vm.colsA.map((c, i0) => (
                      <th key={i0} scope="col">
                        <button
                          type="button"
                          onClick={c.sort}
                          style={{
                            font: 'inherit',
                            color: 'inherit',
                            border: 0,
                            background: 'transparent',
                            padding: '8px 0',
                            cursor: 'pointer',
                          }}
                        >
                          {c.name} {c.dir}
                        </button>
                      </th>
                    ))}
                    <th scope="col" className="mx">
                      Email
                    </th>
                    <th scope="col" className="mx">
                      Phone
                    </th>
                    {vm.cols.map((c, i0) => (
                      <th key={i0} scope="col" className="mx">
                        <button
                          type="button"
                          onClick={c.sort}
                          style={{
                            font: 'inherit',
                            color: 'inherit',
                            border: 0,
                            background: 'transparent',
                            padding: '8px 0',
                            cursor: 'pointer',
                          }}
                        >
                          {c.name} {c.dir}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {vm.rows.map((r, i0) => (
                    <tr key={i0} style={{ background: r.bg }}>
                      <td className="ck" style={{ background: r.bg }}>
                        <input type="checkbox" className="k" aria-label={r.aria} checked={r.on} onChange={r.flip} />
                      </td>
                      <td className="m1" style={{ background: r.bg }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span
                            aria-hidden="true"
                            className="av"
                            style={{ background: r.abg, color: '#1B1726', borderRadius: r.rad }}
                          >
                            {r.ini}
                          </span>
                          <div className="two1">
                            <button
                              type="button"
                              className="l nm"
                              onClick={r.open}
                              style={{ fontWeight: 600, minHeight: 0, whiteSpace: 'nowrap' }}
                            >
                              {r.name}
                            </button>
                            <span className="mob sub">{r.sub}</span>
                          </div>
                          {r.saved && <span style={{ fontSize: '12px', color: '#08683E' }}>Saved</span>}
                        </div>
                      </td>
                      <td className="m2" style={{ background: r.bg }}>
                        <span title={r.slabel} className="sc" style={{ background: r.sbg, color: r.sink }}>
                          {r.score}
                        </span>
                      </td>
                      <td className="ml" style={{ background: r.bg, whiteSpace: 'nowrap' }}>
                        {r.eShown && <span>{r.email}</span>}
                        {r.eHid && (
                          <button type="button" className="b s" aria-label={r.ea} onClick={r.getE}>
                            Show email
                          </button>
                        )}
                        {r.eNone && (
                          <span className="none" title="No email address found">
                            –
                          </span>
                        )}
                      </td>
                      <td style={{ background: r.bg, whiteSpace: 'nowrap' }}>
                        {r.pShown && <span>{r.phone}</span>}
                        {r.pHid && (
                          <button type="button" className="b s" aria-label={r.pa} onClick={r.getP}>
                            Show phone
                          </button>
                        )}
                        {r.pNone && (
                          <span className="none" title="No phone number found">
                            –
                          </span>
                        )}
                      </td>
                      {r.cells.map((c, i1) => (
                        <td key={i1} className={c.none ? 'none mx' : 'mx'} style={{ background: r.bg, whiteSpace: 'nowrap' }}>
                          {c.t}
                        </td>
                      ))}
                      <td style={{ background: r.bg, whiteSpace: 'nowrap' }} hidden={!vm.sigCol}>
                        {r.hasSig && (
                          <span
                            style={{
                              background: '#FFEFD2',
                              color: '#855000',
                              borderRadius: '6px',
                              padding: '3px 8px',
                              fontSize: '13px',
                            }}
                          >
                            {r.sig}
                          </span>
                        )}
                      </td>
                      {r.noted && (
                        <td className="mw" style={{ background: r.bg, minWidth: '240px', fontSize: '13px' }}>
                          {r.note}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {vm.blank && (
            <div className="start">
              <h2>{vm.isWeb ? 'Pull contacts from websites' : 'Start a search'}</h2>
              <p>{vm.blankText}</p>
              <button type="button" className="b mob" onClick={vm.flipFil} hidden={vm.isWeb}>
                Pick filters
              </button>
              {vm.recent.length > 0 && (
                <section className="c">
                  <div className="chd">
                    <h3>Recent searches</h3>
                    <button type="button" className="l" onClick={vm.forget}>
                      Clear
                    </button>
                  </div>
                  {vm.recent.map((x) => (
                    <button key={x.id} type="button" className="l hv ln" onClick={x.go}>
                      <span>
                        <b>{x.name}</b>
                        <small>{x.sub}</small>
                      </span>
                      <span aria-hidden="true">›</span>
                    </button>
                  ))}
                </section>
              )}
            </div>
          )}
          {vm.empty && <Empty {...vm.empty} />}
          {vm.busy && !vm.rows.length && <Waiting text={vm.busyText} />}
          <div
            style={{
              marginTop: 'auto',
              padding: '10px 14px',
              display: vm.rows.length ? 'flex' : 'none',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '10px',
            }}
          >
            {vm.moreText && (
              <button type="button" className="b" onClick={vm.loadMore} style={{ marginRight: 'auto' }}>
                {vm.moreText}
              </button>
            )}
            <span style={{ color: '#5A6272' }}>{vm.pageText}</span>
            <button type="button" className="b" onClick={vm.prev} disabled={vm.noPrev}>
              Previous
            </button>
            <button type="button" className="b" onClick={vm.nxt} disabled={vm.noNext}>
              Next
            </button>
          </div>
        </section>
        {vm.hasOpen && (
          <aside
            className="ins sheet"
            aria-label="Lead details"
            style={{
              width: '336px',
              flex: 'none',
              boxSizing: 'border-box',
              borderLeft: '1px solid #DCE0E7',
              padding: '16px 18px 28px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <span aria-hidden="true" className="av" style={{ background: vm.o.abg, color: '#1B1726', borderRadius: vm.o.rad }}>
                {vm.o.ini}
              </span>
              <div style={{ flex: '1 1 0', minWidth: 0 }}>
                <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, letterSpacing: '-0.015em', lineHeight: '1.25' }}>
                  {vm.o.name}
                </h2>
                <div style={{ color: '#5A6272' }}>{vm.o.sub}</div>
              </div>
              <button
                type="button"
                className="b"
                aria-label="Close details"
                onClick={vm.closeLead}
                style={{ padding: '4px 11px' }}
              >
                ×
              </button>
            </div>
            <div className="wr">
              {vm.o.unsaved && (
                <button type="button" className="b p" onClick={vm.o.save}>
                  Save to list
                </button>
              )}
              {vm.o.saved && (
                <button type="button" className="b" disabled={true}>
                  Saved
                </button>
              )}
              {vm.o.canLike && (
                <button type="button" className="b" onClick={vm.o.like}>
                  Find similar
                </button>
              )}
            </div>
            <div role="group" aria-label="Details" style={{ display: 'flex', gap: '20px', borderBottom: '1px solid #DCE0E7' }}>
              {vm.otabs.map((t, i0) => (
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
                  {t.name}
                </button>
              ))}
            </div>
            {vm.oAbout && (
              <>
                <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '96px minmax(0, 1fr)', gap: '8px 12px' }}>
                  {vm.o.facts.map((f, i0) => (
                    <div key={i0} style={{ display: 'contents' }}>
                      <dt style={{ color: '#5A6272' }}>{f.k}</dt>
                      <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>
                        {f.href ? (
                          <a href={f.href} {...(/^http/.test(f.href) ? { target: '_blank', rel: 'noreferrer' } : {})}>
                            {f.v}
                          </a>
                        ) : (
                          f.v
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="wr">
                  <button type="button" className="b" onClick={vm.o.getE} hidden={!vm.o.canE}>
                    {'Show email '}
                    <span className="cr">1 credit</span>
                  </button>
                  <button type="button" className="b" onClick={vm.o.getP} hidden={!vm.o.canP}>
                    {'Show phone '}
                    <span className="cr">8 credits</span>
                  </button>
                </div>
                {vm.o.hasMates && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <strong style={{ fontWeight: 600, paddingBottom: '4px' }}>{vm.o.mateTitle}</strong>
                    {vm.o.mates.map((m, i0) => (
                      <button
                        key={i0}
                        type="button"
                        className="l hv"
                        onClick={m.go}
                        style={{ display: 'flex', alignItems: 'center', gap: '10px', borderRadius: '8px', padding: '5px' }}
                      >
                        <span
                          aria-hidden="true"
                          className="av"
                          style={{ background: m.abg, color: '#1B1726', borderRadius: m.rad }}
                        >
                          {m.ini}
                        </span>
                        <span>
                          <span style={{ display: 'block', fontWeight: 500 }}>{m.name}</span>
                          <span style={{ display: 'block', fontSize: '13px', color: '#5A6272' }}>{m.title}</span>
                        </span>
                      </button>
                    ))}
                  </section>
                )}
                <section
                  style={{
                    background: '#F7F7FA',
                    borderRadius: '10px',
                    padding: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <strong style={{ fontWeight: 600 }}>AI research</strong>
                  {vm.o.hasNote && <span>{vm.o.note}</span>}
                  {vm.o.noNote && (
                    <>
                      <span style={{ color: '#414959' }}>Reads their website and recent posts, then tells you what matters.</span>
                      <button type="button" className="b" onClick={vm.o.research} style={{ alignSelf: 'flex-start' }}>
                        {'Research '}
                        <span className="cr">3 credits</span>
                      </button>
                    </>
                  )}
                </section>
              </>
            )}
            {vm.oFit && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <span style={{ fontSize: '34px', fontWeight: 600, letterSpacing: '-0.03em' }}>{vm.o.score}</span>
                  <span
                    style={{ background: vm.o.tbg, color: vm.o.tink, borderRadius: '7px', padding: '4px 10px', fontWeight: 600 }}
                  >
                    {vm.o.tier}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {vm.o.why.map((w, i0) => (
                    <div key={i0} style={{ display: 'flex', gap: '10px', padding: '8px 0', borderBottom: '1px solid #E4E7ED' }}>
                      <span aria-hidden="true" style={{ color: w.ink, fontWeight: 700, width: '12px' }}>
                        {w.mark}
                      </span>
                      <span style={{ flexGrow: 1 }}>{w.text}</span>
                      <span style={{ color: w.ink, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{w.p}</span>
                    </div>
                  ))}
                </div>
                <button type="button" className="b" onClick={vm.tIcp}>
                  Change my ideal customer
                </button>
              </>
            )}
            {vm.oWrite && (
              <>
                <div className="wr">
                  {vm.chans.map((c, i0) => (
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
                <div className="wr">
                  {vm.tones.map((c, i0) => (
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
                <textarea
                  className="i"
                  aria-label="Message draft"
                  rows={11}
                  value={vm.o.draft}
                  onChange={vm.o.setDraft}
                  style={{ resize: 'vertical', lineHeight: '1.5' }}
                />
                <span style={{ color: '#855000' }}>{vm.o.limit}</span>
                <button type="button" className="b p" onClick={vm.o.use}>
                  Build an automation from this
                </button>
              </>
            )}
          </aside>
        )}
      </div>
    </>
  );
}
