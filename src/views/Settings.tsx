import React from 'react';
import Link from 'next/link';
import { Pick } from './Pick';
import type { SettingsVM } from '../models/settings';

export function Settings({ vm }: { vm: SettingsVM }) {
  return (
    <>
      <section className="band">
        <div>
          <h1>Settings</h1>
          <p className="dt">Set up how Leadyard looks, sounds and behaves for you and your team. Changes save by themselves.</p>
        </div>
      </section>
      <div className="row" style={{ flexGrow: 1, display: 'flex', minWidth: 0, background: '#F7F7FA' }}>
        <label className="mob sec">
          <span>Section</span>
          <select className="i" value={vm.sec} onChange={vm.setSec}>
            {vm.secs.map((x) => (
              <option key={x.k} value={x.k}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <nav
          className="lst dt"
          aria-label="Settings sections"
          style={{
            width: '226px',
            flex: 'none',
            boxSizing: 'border-box',
            borderRight: '1px solid #DCE0E7',
            background: '#FBFAFD',
            padding: '14px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
          }}
        >
          {vm.secs.map((x, i0) => (
            <button
              key={i0}
              type="button"
              className="l"
              aria-current={x.cur}
              onClick={x.go}
              style={{ fontWeight: x.w, background: x.bg, borderRadius: '9px', padding: '9px 10px', whiteSpace: 'nowrap' }}
            >
              {x.name}
            </button>
          ))}
        </nav>
        <div className="spad" style={{ flex: '1 1 0', minWidth: 0, padding: '22px' }}>
          <div style={{ maxWidth: '860px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {vm.s_profile && (
              <section className="c">
                <div className="rl">
                  <div>
                    <strong>Your name</strong>
                    <span>{'Shown to your team and used as {your name} in messages.'}</span>
                  </div>
                  <input className="i" aria-label="Your name" value={vm.g.name} onChange={vm.g_name} style={{ width: '260px' }} />
                </div>
                <div className="rl">
                  <div>
                    <strong>Work email</strong>
                    <span>Where we send alerts and receipts.</span>
                  </div>
                  <input
                    className="i"
                    type="email"
                    aria-label="Work email"
                    value={vm.g.email}
                    onChange={vm.g_email}
                    style={{ width: '260px' }}
                  />
                </div>
                <div className="rl">
                  <div>
                    <strong>Business name</strong>
                    <span>Used as the sender name on every channel.</span>
                  </div>
                  <input
                    className="i"
                    aria-label="Business name"
                    value={vm.g.biz}
                    onChange={vm.g_biz}
                    style={{ width: '260px' }}
                  />
                </div>
                <div className="rl">
                  <div>
                    <strong>What you sell</strong>
                    <span>AI uses this when it writes for you.</span>
                  </div>
                  <input
                    className="i"
                    aria-label="What you sell"
                    value={vm.sell}
                    onChange={vm.setSell}
                    placeholder="Websites for restaurants"
                    style={{ width: '260px' }}
                  />
                </div>
                <div className="rl">
                  <div>
                    <strong>Currency</strong>
                    <span>Used for deals and reports.</span>
                  </div>
                  <select className="i" aria-label="Currency" value={vm.g.cur} onChange={vm.g_cur} style={{ width: '170px' }}>
                    <option value="Naira (₦)">Naira (₦)</option>
                    <option value="Cedi (GH₵)">Cedi (GH₵)</option>
                    <option value="Shilling (KSh)">Shilling (KSh)</option>
                    <option value="US dollar ($)">US dollar ($)</option>
                    <option value="Rand (R)">Rand (R)</option>
                    <option value="Pound (£)">Pound (£)</option>
                    <option value="Euro (€)">Euro (€)</option>
                    <option value="Dirham (AED)">Dirham (AED)</option>
                  </select>
                </div>
                <div className="rl">
                  <div>
                    <strong>Time zone</strong>
                    <span>Used for schedules and reports.</span>
                  </div>
                  <select className="i" aria-label="Time zone" value={vm.g.tz} onChange={vm.g_tz} style={{ width: '190px' }}>
                    {vm.zones.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </div>
                <div className="rl">
                  <div>
                    <strong>Your plan</strong>
                    <span>{vm.planText}</span>
                  </div>
                  {vm.owner && (
                    <div className="wr">
                      <Link className="b" href="/credits">
                        Change plan
                      </Link>
                      {vm.canStop && (
                        <button type="button" className="b" onClick={vm.stopPlan}>
                          Cancel plan
                        </button>
                      )}
                      {vm.canStay && (
                        <button type="button" className="b" onClick={vm.keepPlan}>
                          {vm.stay}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {vm.kept && (
                  <div className="rl">
                    <div>
                      <strong>Where your work is saved</strong>
                      <span>
                        {vm.kept.kind}, database “{vm.kept.name}”. Every change is saved there at once.
                      </span>
                    </div>
                    <span role="status" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                      <span
                        aria-hidden="true"
                        style={{
                          width: '10px',
                          height: '10px',
                          borderRadius: '5px',
                          background: vm.kept.ok ? '#1F9D61' : '#D64545',
                        }}
                      />
                      {vm.kept.ok ? 'Connected' : 'Not reachable'}
                    </span>
                  </div>
                )}
                <div className="rl">
                  <div>
                    <strong>Sign out</strong>
                    <span>Your automations keep running.</span>
                  </div>
                  <button type="button" className="b" onClick={vm.signOut}>
                    Sign out
                  </button>
                </div>
              </section>
            )}
            {vm.s_team && (
              <section className="c" style={{ overflowX: 'auto' }}>
                <form onSubmit={vm.invite} style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <input
                    className="i"
                    type="email"
                    aria-label="Email to invite"
                    value={vm.inv}
                    onChange={vm.setInv}
                    placeholder="name@company.example"
                    style={{ flex: '1 1 220px', width: 'auto' }}
                  />
                  <button type="submit" className="b p">
                    Send invite
                  </button>
                </form>
                <table className="t rows bare" style={{ minWidth: '640px' }}>
                  <thead>
                    <tr>
                      <th scope="col">Person</th>
                      <th scope="col">Can do</th>
                      <th scope="col">Most credits a month</th>
                      <th scope="col" className="r">
                        Used
                      </th>
                      <th scope="col">Access</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vm.team.map((m, i0) => (
                      <tr key={i0}>
                        <td className="m1">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span
                              aria-hidden="true"
                              className="av"
                              style={{ background: m.abg, color: '#1B1726', borderRadius: m.rad }}
                            >
                              {m.ini}
                            </span>
                            <div>
                              <div style={{ fontWeight: 600 }}>{m.name}</div>
                              <div style={{ fontSize: '13px', color: '#5A6272' }}>{m.mail}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <select className="i" aria-label={m.ra} value={m.role} onChange={m.setRole} style={{ width: '150px' }}>
                            <option value="Owner">Everything</option>
                            <option value="Member">Find and send</option>
                            <option value="Viewer">Look only</option>
                          </select>
                        </td>
                        <td>
                          <select className="i" aria-label={m.ca} value={m.cap} onChange={m.setCap} style={{ width: '120px' }}>
                            <option value="No limit">No limit</option>
                            <option value="200">200</option>
                            <option value="500">500</option>
                            <option value="1000">1,000</option>
                          </select>
                        </td>
                        <td className="r" data-l="Credits used">
                          {m.used}
                        </td>
                        <td className="me">
                          <button type="button" className="b s" disabled={m.own} onClick={m.cut}>
                            {m.btn}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
            {vm.s_customer && (
              <>
                <section className="c" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <p style={{ margin: 0, fontSize: '16px' }}>
                    Pick what your best customers have in common. Every lead is scored against this.
                  </p>
                  <strong style={{ fontWeight: 600 }}>Industries</strong>
                  <div className="wr">
                    <Pick chips={vm.icpInd} more={vm.indMore} add={vm.addInd} label="More industries" />
                  </div>
                  <strong style={{ fontWeight: 600 }}>Cities</strong>
                  <div className="wr">
                    <Pick chips={vm.icpCity} more={vm.cityMore} add={vm.addCity} label="More cities" />
                  </div>
                  <strong style={{ fontWeight: 600 }}>People who can say yes</strong>
                  <div className="wr">
                    <Pick chips={vm.icpLevel} />
                  </div>
                </section>
                <section className="c">
                  <h2 className="ch">Your best matches right now</h2>
                  {!vm.top.length && (
                    <p style={{ margin: 0, padding: '0 20px 20px', color: '#5A6272' }}>
                      Search for leads first. The five that fit you best appear here.
                    </p>
                  )}
                  {vm.top.map((x, i0) => (
                    <div
                      key={i0}
                      style={{
                        borderTop: '1px solid #E4E7ED',
                        padding: '10px 20px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="av"
                        style={{ background: x.abg, color: '#1B1726', borderRadius: x.rad }}
                      >
                        {x.ini}
                      </span>
                      <div style={{ flexGrow: 1 }}>
                        <strong style={{ fontWeight: 600 }}>{x.name}</strong>
                        <div style={{ color: '#5A6272', fontSize: '13px' }}>{x.sub}</div>
                      </div>
                      <span className="sc" style={{ background: x.sbg, color: x.sink }}>
                        {x.n}
                      </span>
                    </div>
                  ))}
                </section>
              </>
            )}
            {vm.s_voice && (
              <>
                <section className="c">
                  <div className="rl">
                    <div>
                      <strong>Tone</strong>
                      <span>How your messages should feel.</span>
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
                  </div>
                  <div className="rl">
                    <div>
                      <strong>Sign off with</strong>
                      <span>Goes at the end of every email.</span>
                    </div>
                    <input
                      className="i"
                      aria-label="Sign off with"
                      value={vm.g.sign}
                      onChange={vm.g_sign}
                      style={{ width: '260px' }}
                    />
                  </div>
                  <div className="rl">
                    <div>
                      <strong>Words to avoid</strong>
                      <span>Separate them with commas.</span>
                    </div>
                    <input
                      className="i"
                      aria-label="Words to avoid"
                      value={vm.g.ban}
                      onChange={vm.g_ban}
                      style={{ width: '260px' }}
                    />
                  </div>
                  <div className="rl">
                    <div>
                      <strong>Example link</strong>
                      <span>Fills in {'{example link}'} in your messages.</span>
                    </div>
                    <input
                      className="i"
                      aria-label="Example link"
                      value={vm.example}
                      onChange={vm.setExample}
                      placeholder="https://"
                      style={{ width: '260px' }}
                    />
                  </div>
                </section>
                <section
                  style={{
                    background: '#EFE9FF',
                    borderRadius: '14px',
                    padding: '20px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <strong style={{ fontWeight: 600 }}>
                    {'How an email to '}
                    {vm.pvName}
                    {' would read'}
                  </strong>
                  <p
                    style={{
                      margin: 0,
                      whiteSpace: 'pre-line',
                      background: '#FFFFFF',
                      borderRadius: '12px',
                      padding: '18px',
                      fontSize: '15px',
                    }}
                  >
                    {vm.preview}
                  </p>
                </section>
              </>
            )}
            {vm.s_conn && (
              <>
                {vm.cgs.map((g, i0) => (
                  <section key={i0} className="c">
                    <h2 className="ch">{g.name}</h2>
                    {g.items.map((a, i1) => (
                      <div
                        key={i1}
                        className="cnx"
                        style={{
                          borderTop: '1px solid #E4E7ED',
                          padding: '12px 20px',
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          gap: '8px 20px',
                        }}
                      >
                        <div style={{ flex: '1 1 280px' }}>
                          <div style={{ fontWeight: 600, fontSize: '15px' }}>{a.name}</div>
                          <div style={{ color: '#5A6272' }}>
                            {a.use}
                            {'. '}
                            {a.rule}
                          </div>
                        </div>
                        <span style={{ fontWeight: 500, color: a.tone, minWidth: '104px' }}>{a.state}</span>
                        <button type="button" className={a.cls} onClick={a.flip} style={{ minWidth: '104px' }}>
                          {a.btn}
                        </button>
                      </div>
                    ))}
                  </section>
                ))}
              </>
            )}
            {vm.s_sending && (
              <section className="c">
                <div className="rl">
                  <div>
                    <strong>Emails a day</strong>
                    <span>Each automation can go lower than this, never higher.</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <input
                      type="range"
                      aria-label="Emails a day"
                      min={10}
                      max={300}
                      step={10}
                      value={vm.g.day}
                      onChange={vm.g_day}
                      style={{ width: '180px', accentColor: '#1B1726' }}
                    />
                    <strong style={{ width: '34px', textAlign: 'right' }}>{vm.g.day}</strong>
                  </div>
                </div>
                <div className="rl">
                  <div>
                    <strong>Warm up a new address</strong>
                    <span>Starts at 10 a day and grows, so your emails stay out of spam.</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={vm.g.warm}
                    aria-label="Warm up a new address"
                    onClick={vm.g_warm}
                    className="sw"
                    style={{ background: vm.g.warmT, justifyContent: vm.g.warmJ }}
                  >
                    <span style={{ width: '18px', height: '18px', borderRadius: '9px', background: '#FFFFFF' }} />
                  </button>
                </div>
                <div className="rl">
                  <div>
                    <strong>Know when emails are opened</strong>
                    <span>Adds a tiny image to each email.</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={vm.g.track}
                    aria-label="Know when emails are opened"
                    onClick={vm.g_track}
                    className="sw"
                    style={{ background: vm.g.trackT, justifyContent: vm.g.trackJ }}
                  >
                    <span style={{ width: '18px', height: '18px', borderRadius: '9px', background: '#FFFFFF' }} />
                  </button>
                </div>
                <div className="rl">
                  <div>
                    <strong>Unsubscribe line</strong>
                    <span>Added to every email. You can reword it, not remove it.</span>
                  </div>
                  <input
                    className="i"
                    aria-label="Unsubscribe line"
                    value={vm.g.unsub}
                    onChange={vm.g_unsub}
                    style={{ width: '300px' }}
                  />
                </div>
                <div className="rl">
                  <div style={{ flex: '1 1 100%' }}>
                    <strong>Never contact</strong>
                    <span>
                      {vm.noN}
                      {' on the list. People who say stop are added for you.'}
                    </span>
                  </div>
                  <textarea
                    className="i"
                    aria-label="Never contact"
                    rows={5}
                    value={vm.g.never}
                    onChange={vm.g_never}
                    style={{ resize: 'vertical' }}
                  />
                </div>
              </section>
            )}
            {vm.s_alerts && (
              <section className="c" style={{ overflowX: 'auto' }}>
                <table className="t fit" style={{ minWidth: '520px' }}>
                  <thead>
                    <tr>
                      <th scope="col">Tell me when</th>
                      <th scope="col">In the app</th>
                      <th scope="col">Email</th>
                      <th scope="col">WhatsApp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vm.matrix.map((m, i0) => (
                      <tr key={i0}>
                        <td style={{ fontWeight: 500, height: '50px' }}>{m.name}</td>
                        {m.on.map((c, i1) => (
                          <td key={i1}>
                            <input type="checkbox" className="k" aria-label={c.aria} checked={c.on} onChange={c.flip} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
            {vm.s_api && (
              <>
                <section className="c" style={{ overflowX: 'auto' }}>
                  <div style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
                    <p style={{ margin: 0, flex: '1 1 300px' }}>
                      Use a key to pull leads into your own system or start an automation from it.
                    </p>
                    <button type="button" className="b p" onClick={vm.newKey}>
                      Create a key
                    </button>
                  </div>
                  {!vm.keys.length && (
                    <p style={{ margin: 0, padding: '0 22px 18px', color: '#5A6272' }}>
                      No keys yet. Create one to add leads from your own system or read them from there.
                    </p>
                  )}
                  <table className="t rows bare" style={{ minWidth: '560px', display: vm.keys.length ? undefined : 'none' }}>
                    <thead>
                      <tr>
                        <th scope="col">Name</th>
                        <th scope="col">Key</th>
                        <th scope="col">Last used</th>
                        <th scope="col">Access</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vm.keys.map((k, i0) => (
                        <tr key={i0}>
                          <td className="m1" style={{ fontWeight: 600 }}>
                            {k.name}
                          </td>
                          <td className="mw" style={{ fontFamily: 'ui-monospace, monospace', fontSize: '13px' }}>
                            {k.mask}
                          </td>
                          <td data-l="Last used">{k.used}</td>
                          <td className="m2">
                            <button type="button" className="b s" onClick={k.cut}>
                              Turn off
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
                <section className="c" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: 600 }}>
                    Send events to this address
                    <input
                      className="i"
                      type="url"
                      value={vm.g.hook}
                      onChange={vm.g_hook}
                      placeholder="https://"
                      style={{ fontWeight: 400 }}
                    />
                  </label>
                  <div className="wr">
                    {vm.evs.map((c, i0) => (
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
                  <button type="button" className="b" onClick={vm.ping} style={{ alignSelf: 'flex-start' }}>
                    Send a test event
                  </button>
                </section>
              </>
            )}
            {vm.s_safe && (
              <section className="c">
                <div className="rl">
                  <div>
                    <strong>Ask for a code when signing in</strong>
                    <span>Sent to your phone or authenticator app.</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={vm.g.two}
                    aria-label="Ask for a code when signing in"
                    onClick={vm.g_two}
                    className="sw"
                    style={{ background: vm.g.twoT, justifyContent: vm.g.twoJ }}
                  >
                    <span style={{ width: '18px', height: '18px', borderRadius: '9px', background: '#FFFFFF' }} />
                  </button>
                </div>
                <div className="rl">
                  <div>
                    <strong>Sign out after</strong>
                    <span>When nobody has used Leadyard for a while.</span>
                  </div>
                  <select
                    className="i"
                    aria-label="Sign out after"
                    value={vm.g.idle}
                    onChange={vm.g_idle}
                    style={{ width: '130px' }}
                  >
                    <option value="1 hour">1 hour</option>
                    <option value="1 day">1 day</option>
                    <option value="1 week">1 week</option>
                    <option value="Never">Never</option>
                  </select>
                </div>
                <div className="rl">
                  <div>
                    <strong>Delete old leads</strong>
                    <span>Removes people you have not contacted in a long time.</span>
                  </div>
                  <select
                    className="i"
                    aria-label="Delete old leads"
                    value={vm.g.keep}
                    onChange={vm.g_keep}
                    style={{ width: '150px' }}
                  >
                    <option value="Never">Never</option>
                    <option value="After 1 year">After 1 year</option>
                    <option value="After 2 years">After 2 years</option>
                  </select>
                </div>
                <div className="rl">
                  <div>
                    <strong>Download everything</strong>
                    <span>Your leads, messages and deals in one file.</span>
                  </div>
                  <button type="button" className="b" onClick={vm.dl}>
                    Prepare download
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
