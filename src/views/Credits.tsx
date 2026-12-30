import React from 'react';
import { Currency } from './Currency';
import type { CreditsVM } from '../models/credits';

export function Credits({ vm }: { vm: CreditsVM }) {
  return (
    <>
      <section className="band">
        <div>
          <h1>Billing</h1>
          <p>Your plan, your credits and what you paid.</p>
        </div>
      </section>
      <div className="page bill">
        <section className="c kp" aria-label="Summary">
          <div>
            <span>Plan</span>
            <strong>{vm.planNow}</strong>
            <small>{vm.planWhen}</small>
          </div>
          <div>
            <span>Credits left</span>
            <strong>{vm.credits}</strong>
            <span aria-hidden="true" className="meter">
              <i style={{ width: vm.creditW }} />
            </span>
          </div>
          <div>
            <span>Used this month</span>
            <strong>{vm.cUsed}</strong>
            <small>credits</small>
          </div>
        </section>
        <section className="c">
          <div className="chd">
            <h2>Plans</h2>
            <Currency value={vm.cur} pick={vm.setCur} />
          </div>
          {vm.closed && (
            <p className="note" role="note">
              {vm.closed}
            </p>
          )}
          <div className="plans">
            {vm.plans.map((p) => (
              <article key={p.id} className={p.mine ? 'mine' : ''}>
                <h3>{p.name}</h3>
                <div className="pr">
                  <strong>{p.price}</strong> {p.per}
                </div>
                <ul>
                  {p.points.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                <button type="button" className={p.btn.startsWith('Choose') ? 'b p' : 'b'} disabled={p.off} onClick={p.go}>
                  {p.btn}
                </button>
              </article>
            ))}
          </div>
          {vm.notOwner && <p className="note">Only the owner of this workspace can change the plan.</p>}
        </section>
        <div className="cols2">
          <section className="c">
            <div className="chd">
              <h2>Extra credits</h2>
              <span>Paid once, on top of your plan.</span>
            </div>
            {vm.packs.map((x) => (
              <div key={x.n} className="ln">
                <strong>
                  {x.n}
                  {' credits'}
                </strong>
                <span className="amt">{x.price}</span>
                <button type="button" className="b" disabled={x.off} onClick={x.buy} aria-label={'Buy ' + x.n + ' credits'}>
                  Buy
                </button>
              </div>
            ))}
            {vm.canTopup && (
              <div className="rl">
                <div>
                  <strong>Top up by itself</strong>
                  <span>Buys 500 credits with your saved card when you drop below 100.</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={vm.topup}
                  aria-label="Top up by itself"
                  onClick={vm.fT}
                  className="sw"
                  style={{ background: vm.tT, justifyContent: vm.tJ }}
                >
                  <span style={{ width: '18px', height: '18px', borderRadius: '9px', background: '#FFFFFF' }} />
                </button>
              </div>
            )}
            <div className="rl">
              <div>
                <strong>Limit for automations</strong>
                <span>The most they can use in a day.</span>
              </div>
              <select
                className="i"
                aria-label="Daily limit for automations"
                value={vm.cap}
                onChange={vm.setCap2}
                style={{ width: '100px' }}
              >
                <option value="200">200</option>
                <option value="500">500</option>
                <option value="1000">1,000</option>
              </select>
            </div>
          </section>
          <section className="c">
            <div className="chd">
              <h2>What credits are for</h2>
            </div>
            {vm.cBuys.map((x) => (
              <div key={x.k} className="ln sm">
                <span>{x.k}</span>
                <strong>{x.n}</strong>
              </div>
            ))}
          </section>
        </div>
        <div className="cols2">
          {vm.showBills && (
            <section className="c">
              <div className="chd">
                <h2>Payments</h2>
              </div>
              {!vm.bills.length && <p className="note">No payments yet.</p>}
              {vm.bills.map((b) => (
                <div key={b.ref} className="ln">
                  <span>
                    <b>{b.what}</b>
                    <small>
                      {b.when}, {b.ref}
                    </small>
                  </span>
                  <span>{b.state}</span>
                  <strong className="amt">{b.amount}</strong>
                </div>
              ))}
            </section>
          )}
          <section className="c">
            <div className="chd">
              <h2>Credits used this month</h2>
            </div>
            {vm.cNone && <p className="note">Nothing used yet.</p>}
            {vm.cBy.map((x) => (
              <div key={x.k} className="use">
                <span>{x.k}</span>
                <span aria-hidden="true">
                  <i style={{ width: x.w }} />
                </span>
                <strong>{x.n}</strong>
              </div>
            ))}
            {!vm.noLog && <h3 className="sub3">Latest</h3>}
            {vm.cLog.map((r, i) => (
              <div key={i} className="ln">
                <span>
                  <b>{r.b}</b>
                  <small>
                    {r.a}, {r.c}
                  </small>
                </span>
                <strong className="amt">{r.n}</strong>
              </div>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}
