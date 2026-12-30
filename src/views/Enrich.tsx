import React from 'react';
import { Empty, Waiting } from './Empty';
import type { EnrichVM } from '../models/enrich';

export function Enrich({ vm }: { vm: EnrichVM }) {
  return (
    <>
      <section className="band">
        <div>
          <h1>Import a list</h1>
          <p>
            Already have names in a spreadsheet or notebook? Bring them in and we fill in the missing emails, phone numbers and
            company details.
          </p>
        </div>
      </section>
      <div className="row" style={{ flexGrow: 1, display: 'flex', minWidth: 0 }}>
        <aside
          className="lst"
          style={{
            width: '330px',
            flex: 'none',
            boxSizing: 'border-box',
            borderRight: '1px solid #DCE0E7',
            background: '#FBFAFD',
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <label htmlFor="raw" style={{ fontSize: '16px', fontWeight: 600 }}>
            Paste names, or choose a file
          </label>
          <span style={{ color: '#414959' }}>One person or business per line.</span>
          <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={vm.drop}>
            <input type="file" accept=".csv,.txt,.tsv" aria-label="Choose a CSV or text file" onChange={vm.pickFile} />
            <strong style={{ fontWeight: 600 }}>Choose a CSV file</strong>
            <span style={{ color: '#5A6272', fontSize: '13px' }}>or drop it here</span>
          </label>
          <textarea
            id="raw"
            className="i"
            rows={12}
            value={vm.raw}
            onChange={vm.setRaw}
            placeholder={'Ada Obi, ada@shop.com, 0803 000 0000\nGolden Kitchen\nshop.com'}
            style={{ resize: 'vertical', lineHeight: '1.6' }}
          />
          <button type="button" className="b p" onClick={vm.check} disabled={!vm.eCan}>
            {vm.eBusy ? 'Checking…' : vm.eCan ? 'Check ' + vm.eN + ' for free' : 'Check for free'}
          </button>
        </aside>
        <section style={{ flex: '1 1 0', minWidth: 0 }}>
          {vm.e0 && !vm.eBusy && <Empty {...vm.start} />}
          {vm.e0 && vm.eBusy && <Waiting text="Reading your list. Websites take a few seconds each." />}
          {vm.eReady && (
            <>
              <div style={{ padding: '14px 18px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
                <div style={{ marginRight: 'auto', display: 'flex', flexWrap: 'wrap', gap: '6px 24px' }}>
                  {vm.eSum.map((x, i0) => (
                    <div key={i0}>
                      <span className="big">{x.n}</span> <span style={{ color: '#414959' }}>{x.k}</span>
                    </div>
                  ))}
                </div>
                {vm.e1 && vm.eMine && (
                  <button type="button" className="b p" onClick={vm.eOnlyMine}>
                    {vm.eMineText}
                  </button>
                )}
                {vm.e1 && vm.ePay && (
                  <button type="button" className="b p" onClick={vm.eGo}>
                    {vm.eCost}
                  </button>
                )}
                {vm.e2 && (
                  <button type="button" className="b p" onClick={vm.eSave}>
                    Save to a list
                  </button>
                )}
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table className="t rows bare" style={{ minWidth: '760px' }}>
                  <thead>
                    <tr>
                      <th scope="col">You gave us</th>
                      <th scope="col">Match</th>
                      <th scope="col">Role or industry</th>
                      <th scope="col">Email</th>
                      <th scope="col">Phone</th>
                      <th scope="col">City</th>
                      <th scope="col">Size or rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vm.eRows.map((r, i0) => (
                      <tr key={i0}>
                        <td className="m1" style={{ fontWeight: 600 }}>
                          {r.given}
                        </td>
                        <td className="m2" style={{ color: r.tone, fontWeight: 500 }}>
                          {r.ok}
                        </td>
                        <td className="mw gy">{r.who}</td>
                        <td data-l="Email">{r.email}</td>
                        <td data-l="Phone">{r.phone}</td>
                        <td className="mx">{r.city}</td>
                        <td className="mx">{r.size}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <h2 className="ch" style={{ paddingTop: '26px' }} hidden={vm.eNoOld}>
            Earlier imports
          </h2>
          <div style={{ overflowX: 'auto' }} hidden={vm.eNoOld}>
            <table className="t rows bare" style={{ minWidth: '600px' }}>
              <thead>
                <tr>
                  <th scope="col">Import</th>
                  <th scope="col">When</th>
                  <th scope="col" className="r">
                    Rows
                  </th>
                  <th scope="col" className="r">
                    Filled in
                  </th>
                  <th scope="col" className="r">
                    Credits
                  </th>
                </tr>
              </thead>
              <tbody>
                {vm.eOld.map((x, i0) => (
                  <tr key={i0}>
                    <td style={{ fontWeight: 600 }}>{x.a}</td>
                    <td>{x.b}</td>
                    <td className="r">{x.c}</td>
                    <td className="r">{x.d}</td>
                    <td className="r">{x.e}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
