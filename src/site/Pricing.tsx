'use client';
import React from 'react';
import Link from 'next/link';
import { keepCur, payCur } from '../currency';
import { Currency } from '../views/Currency';
import { PACKS, PLANS, PLAN_IDS, money, planCredits } from '../../shared/plans.ts';
import type { Cur, Plan, PlanId } from '../../shared/plans.ts';
import { Frame, StartFree } from './Frame';
import { Pick, useMe } from './Pick';
import type { Site } from '../../server/site.ts';

const CARDS: { id: PlanId; bg: string; ink: string; corner: string; tick: string; points: string[]; btn: string }[] = [
  {
    id: 'free',
    bg: '#F0EDF6',
    ink: '#1B1726',
    corner: '20px',
    tick: '#1B1726',
    points: ['1 person', '2 automations', 'All five lead types'],
    btn: 'Start free',
  },
  {
    id: 'starter',
    bg: '#A9D4FF',
    ink: '#1B1726',
    corner: '20px',
    tick: '#1B1726',
    points: ['1 person', '5 automations', 'WhatsApp and TikTok replies'],
    btn: 'Choose Starter',
  },
  {
    id: 'growth',
    bg: '#1B1726',
    ink: '#FFFFFF',
    corner: '20px 84px 20px 20px',
    tick: '#7FDDB0',
    points: ['5 people', 'Unlimited automations', 'AI phone calls', 'Ready to buy alerts'],
    btn: 'Choose Growth',
  },
  {
    id: 'agency',
    bg: '#C3B1FF',
    ink: '#1B1726',
    corner: '20px',
    tick: '#1B1726',
    points: ['Unlimited people', 'A limit for each teammate', 'API and webhooks'],
    btn: 'Choose Agency',
  },
];
const SLIDERS: ['em' | 'ph' | 'ai' | 'wa', string, number, number][] = [
  ['em', 'Email addresses a month', 2000, 20],
  ['ph', 'Phone numbers a month', 400, 5],
  ['ai', 'Leads researched by AI', 1000, 10],
  ['wa', 'WhatsApp messages', 2000, 20],
];
const many = (n: number) => (n === Infinity ? 'Unlimited' : String(n)),
  yes = (on: boolean) => (on ? 'Yes' : 'No');
const ROWS: [string, (p: Plan, id: PlanId) => string][] = [
  ['Credits each month', (p, id) => p.credits.toLocaleString('en') + (id === 'free' ? ' once' : '')],
  ['People', (p) => many(p.people)],
  ['Automations', (p) => many(p.autos)],
  ['Search and fit score', () => 'Yes'],
  ['AI phone calls', (p) => yes(p.calls)],
  ['API and webhooks', (p) => yes(p.api)],
];
const questions = (site: Site) => [
  [
    'What does a search cost?',
    'Searching for businesses and companies is free. Finding a new person costs 1 credit, and their work email is included.',
  ],
  ['What happens when I run out?', 'Automations pause and tell you. Nothing is charged unless you turn on automatic top-ups.'],
  ['Do unused credits carry over?', site.rollover || 'Yes. Credits you do not use stay in your account when a new month starts.'],
  [
    'How can I pay?',
    'By card, in naira or in US dollars. Paystack or Stripe handles the payment, and we never see your card number.',
  ],
  ['Can I buy extra?', 'Yes. Packs of 500, 2,000 and 10,000 credits are on the Billing page of the app. You pay for them once.'],
  ['Can I cancel?', `Any time, on the Billing page. You keep your leads and can download them. ${site.refund}`.trim()],
];

export function Pricing({ site }: { site: Site }) {
  const [use, setUse] = React.useState({ em: 300, ph: 25, ai: 120, wa: 200 }),
    [cur, setCur] = React.useState<Cur>('NGN'),
    me = useMe(),
    faq = questions(site),
    total = use.em + use.ph * 8 + use.ai * 3 + use.wa,
    fit = PLAN_IDS.find((p) => total <= PLANS[p].credits),
    fits = !fit ? 'Agency plus an extra pack.' : fit === 'free' ? 'Free covers your first month.' : PLANS[fit].name + ' fits.';
  React.useEffect(() => setCur(payCur()), []);
  return (
    <Frame top="#FFC83D" end={<StartFree />}>
      <main>
        <section style={{ background: '#FFC83D' }}>
          <div className="w" style={{ paddingTop: '52px', paddingBottom: '150px' }}>
            <h1
              className="g"
              style={{
                fontWeight: 800,
                fontSize: 'clamp(46px, 6.4vw, 92px)',
                lineHeight: 0.95,
                letterSpacing: '-0.035em',
                maxWidth: '10em',
              }}
            >
              Pay when we find someone
            </h1>
            <p style={{ fontSize: '20px', maxWidth: '32em', margin: '22px 0 0' }}>
              Searching, scoring, saving and sending email cost nothing. Credits are for the things that help you reach a person.
            </p>
          </div>
        </section>
        <section>
          <div className="w" style={{ marginTop: '-96px', paddingBottom: '88px' }}>
            <div className="wr cpick">
              <Currency
                value={cur}
                pick={(c) => {
                  keepCur(c);
                  setCur(c);
                }}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(258px, 1fr))', gap: '14px' }}>
              {CARDS.map((p, i) => (
                <article
                  key={i}
                  className="lift"
                  style={{
                    background: p.bg,
                    color: p.ink,
                    borderRadius: p.corner,
                    padding: '30px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                  }}
                >
                  <h2 className="g" style={{ fontWeight: 700, fontSize: '26px' }}>
                    {PLANS[p.id].name}
                  </h2>
                  <div className="g" style={{ fontWeight: 800, fontSize: '34px', lineHeight: 1 }}>
                    {money(site.prices[cur][p.id], cur)}
                    {p.id !== 'free' && <small> a month</small>}
                  </div>
                  <strong style={{ fontWeight: 600 }}>{p.id === 'free' ? '200 credits, once' : planCredits(p.id)}</strong>
                  <ul
                    style={{
                      margin: 0,
                      padding: 0,
                      listStyle: 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '9px',
                      flexGrow: 1,
                    }}
                  >
                    {p.points.map((x, i) => (
                      <li key={i} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <svg
                          aria-hidden="true"
                          width={20}
                          height={20}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke={p.tick}
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{ flex: 'none' }}
                        >
                          <path d="M5 12l5 5 9-11" />
                        </svg>
                        <span>{x}</span>
                      </li>
                    ))}
                  </ul>
                  <Pick me={me} plan={p.id} name={p.btn} cur={cur} />
                </article>
              ))}
            </div>
            <div className="packs">
              <h2 className="g">Need more in a busy month?</h2>
              <ul>
                {PACKS.map((n) => (
                  <li key={n}>
                    {n.toLocaleString('en')} extra credits <strong>{money(site.prices[cur][n], cur)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
        <section style={{ background: '#FF9B7A' }}>
          <div
            className="w"
            style={{
              paddingTop: '84px',
              paddingBottom: '84px',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '40px 72px',
              alignItems: 'center',
            }}
          >
            <div style={{ flex: '1 1 420px', minWidth: 0 }}>
              <h2
                className="g"
                style={{ fontWeight: 800, fontSize: 'clamp(36px, 4.6vw, 60px)', lineHeight: 1, marginBottom: '26px' }}
              >
                How many credits will I need?
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {SLIDERS.map(([k, name, max, step], i) => (
                  <label key={i} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                      <span>{name}</span>
                      <strong style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{use[k]}</strong>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={max}
                      step={step}
                      value={use[k]}
                      onChange={(e) => setUse({ ...use, [k]: +e.target.value })}
                      style={{ width: '100%', accentColor: '#1B1726', height: '28px' }}
                    />
                  </label>
                ))}
              </div>
            </div>
            <div
              style={{ flex: '1 1 340px', background: '#FFFFFF', borderRadius: '24px 110px 24px 24px', padding: '36px' }}
              aria-live="polite"
            >
              <div
                className="g"
                style={{
                  fontWeight: 800,
                  fontSize: 'clamp(60px, 8vw, 104px)',
                  lineHeight: 1,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {total.toLocaleString('en')}
              </div>
              <p style={{ margin: '6px 0 20px', fontSize: '19px' }}>
                {'credits a month. '}
                <strong style={{ fontWeight: 600 }}>{fits}</strong>
              </p>
              <Link className="b p x" href="/signup">
                Start free
              </Link>
            </div>
          </div>
        </section>
        <section>
          <div className="w" style={{ paddingTop: '88px', paddingBottom: '88px' }}>
            <h2
              className="g"
              style={{ fontWeight: 800, fontSize: 'clamp(36px, 4.2vw, 56px)', lineHeight: 1, marginBottom: '26px' }}
            >
              Side by side
            </h2>
            <div style={{ overflowX: 'auto' }}>
              <table className="t cmp" style={{ minWidth: '720px', fontSize: '17px' }}>
                <thead>
                  <tr>
                    <th
                      scope="col"
                      style={{
                        width: '32%',
                        fontSize: '16px',
                        color: '#1B1726',
                        fontWeight: 600,
                        background: '#FFFFFF',
                        borderBottom: '2px solid #1B1726',
                      }}
                    >
                      What you get
                    </th>
                    {PLAN_IDS.map((p, i) => (
                      <th
                        key={i}
                        scope="col"
                        style={{
                          width: '17%',
                          fontSize: '16px',
                          color: '#1B1726',
                          fontWeight: 600,
                          background: '#FFFFFF',
                          borderBottom: '2px solid #1B1726',
                        }}
                      >
                        {PLANS[p].name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {([['Price each month', (_p, id) => money(site.prices[cur][id], cur)], ...ROWS] as typeof ROWS).map(
                    ([name, value], i) => (
                      <tr key={i}>
                        <th
                          scope="row"
                          style={{
                            background: '#FFFFFF',
                            color: '#1B1726',
                            fontSize: '17px',
                            height: '54px',
                            borderBottom: '1px solid #CFC9DC',
                          }}
                        >
                          {name}
                        </th>
                        {PLAN_IDS.map((p, i) => (
                          <td key={i} style={{ height: '54px', borderBottom: '1px solid #CFC9DC' }}>
                            {value(PLANS[p], p)}
                          </td>
                        ))}
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
        <section style={{ background: '#C3B1FF' }}>
          <div
            className="w"
            style={{ paddingTop: '80px', paddingBottom: '80px', display: 'flex', flexWrap: 'wrap', gap: '32px 72px' }}
          >
            <h2 className="g" style={{ flex: '1 1 300px', fontWeight: 800, fontSize: 'clamp(36px, 4.2vw, 56px)', lineHeight: 1 }}>
              About credits
            </h2>
            <div style={{ flex: '2 1 540px', borderTop: '2px solid #1B1726' }}>
              {faq.map(([q, a], i) => (
                <details key={i} open={i === 0}>
                  <summary>{q}</summary>
                  <p style={{ margin: '0 0 22px', maxWidth: '42em' }}>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
    </Frame>
  );
}
