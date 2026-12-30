'use client';
import React from 'react';
import Link from 'next/link';
import { Frame, INK, StartFree } from './Frame';
import { Demo } from './Demo';

const IC: Record<string, string> = {
  lists: 'M4 5h16M4 12h16M4 19h10',
  eye: 'M2 12c3-5 6.500-7 10-7s7 2 10 7c-3 5-6.500 7-10 7s-7-2-10-7M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5',
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
  clock: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17M12 7.500V12l3 2',
  split: 'M12 3v6M12 9l-6 6v6M12 9l6 6v6',
  chat: 'M4 5h16v11H9l-5 4z',
  play: 'M9 17V5l10-2v12M9 17a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0M19 15a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6zM4 17h16M10 20.500h4',
  find: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M16 16l5 5',
  star: 'M12 4l2.500 5.200 5.500.800-4 4 1 5.700-5-2.700-5 2.700 1-5.700-4-4 5.500-.800z',
  gate: 'M5 12l4 4 10-10',
};
const COL: Record<string, string> = { s: '#7FDDB0', f: '#C3B1FF', m: '#A9D4FF', d: '#FFC83D', u: '#FFB3D1' };
/** Colour, icon, name, details, and 1 when the step hangs under a branch. */
type Step = [c: string, icon: string, name: string, text: string, inside?: 1];
const PLAYS: [text: string, steps: Step[]][] = [
  [
    'When a lead joins my list, research them, send an email and wait 3 days. If they reply, message them on WhatsApp. If not, send a second email.',
    [
      ['s', 'lists', 'Lead joins a list', 'Any list'],
      ['f', 'eye', 'Research with AI', 'What do they need?'],
      ['m', 'mail', 'Send email', 'A quick idea for you'],
      ['d', 'clock', 'Wait', '3 days'],
      ['d', 'split', 'Did they reply?', 'Checks every channel'],
      ['m', 'chat', 'If yes, WhatsApp', 'Here is the example', 1],
      ['m', 'mail', 'If no, second email', 'Example for your business', 1],
    ],
  ],
  [
    'When someone messages me on TikTok, reply and ask about their business. If they are interested, book a meeting and tell me.',
    [
      ['s', 'play', 'New TikTok message', 'Any message'],
      ['m', 'play', 'Reply on TikTok', 'Which business is this for?'],
      ['d', 'split', 'Are they interested?', 'AI reads the answer'],
      ['u', 'cal', 'If yes, book a meeting', '30 minutes', 1],
      ['u', 'bell', 'Notify me', 'In the app', 1],
    ],
  ],
  [
    'Every Monday, find new restaurants in Lagos with no website, score them, wait for my approval, then email them.',
    [
      ['s', 'clock', 'Every Monday', '08:00'],
      ['f', 'find', 'Find new leads', 'Restaurants, Lagos, no website'],
      ['f', 'star', 'Score the fit', 'Keep the best'],
      ['d', 'gate', 'Wait for my approval', 'Shows up in To do'],
      ['m', 'mail', 'Send email', 'A quick idea for you'],
    ],
  ],
];

const TABS = [
  ['signals', 'Ready to buy', '#FFC83D'],
  ['find', 'Search', '#FFC83D'],
  ['lists', 'My leads', '#C3B1FF'],
  ['build', 'Automation', '#FF9B7A'],
  ['inbox', 'Inbox', '#FF9B7A'],
  ['deals', 'Deals', '#7FDDB0'],
];
const DOTS = [
  ['', '28%', '34%', '34px', '50%', '#C3B1FF'],
  ['pl', '66%', '26%', '42px', '50% 50% 9px 9px', '#FF9B7A'],
  ['', '74%', '58%', '30px', '8px', '#7FDDB0'],
  ['', '38%', '70%', '46px', '50%', '#A9D4FF'],
  ['pl', '56%', '52%', '26px', '50% 50% 50% 7px', '#FFB3D1'],
  ['', '20%', '58%', '24px', '8px', '#FFF'],
  ['', '52%', '16%', '22px', '50%', '#7FDDB0'],
];
const MOVES = [
  {
    name: 'Find',
    bg: '#FFC83D',
    corner: '24px 120px 24px 24px',
    text: 'Describe who you want. Search people, companies, local shops, social accounts and websites, best match first.',
    where: 'Search, Ready to buy, Import a list',
    art: (
      <svg aria-hidden="true" width={230} height={84} viewBox="0 0 230 84" fill="none">
        <circle cx="42" cy="38" r="29" fill="#FFF" stroke="#1B1726" strokeWidth="7" />
        <path d="M63 59l19 19" stroke="#1B1726" strokeWidth="10" strokeLinecap="round" />
        <g className="bob">
          <circle cx="126" cy="40" r="17" fill="#1B1726" />
          <rect x="158" y="24" width={32} height={32} rx="7" fill="#FF9B7A" />
        </g>
      </svg>
    ),
  },
  {
    name: 'Keep',
    bg: '#C3B1FF',
    corner: '120px 24px 24px 24px',
    text: 'Save the good ones. Lists sort themselves, so you always know who is hot and who went quiet.',
    where: 'My leads',
    art: (
      <svg aria-hidden="true" width={230} height={84} viewBox="0 0 230 84" fill="none">
        <g transform="translate(56 0)">
          <rect x="6" y="18" width={92} height={58} rx="10" fill="#FFF" transform="rotate(-8 50 46)" />
          <rect className="bob" x="30" y="14" width={100} height={62} rx="10" fill="#1B1726" />
          <path d="M50 36h56M50 54h34" stroke="#FFF" strokeWidth="5" strokeLinecap="round" />
        </g>
      </svg>
    ),
  },
  {
    name: 'Reach out',
    bg: '#FF9B7A',
    corner: '24px 24px 24px 120px',
    text: 'Messages go out on their own across email, WhatsApp, TikTok, Instagram and phone. You step in when someone answers.',
    where: 'Automations, Inbox, To do',
    art: (
      <div style={{ paddingLeft: '40px' }}>
        <svg aria-hidden="true" width={230} height={84} viewBox="0 0 230 84" fill="none">
          <path className="fl" d="M44 42h40c18 0 12-24 32-24h20M84 42c18 0 12 24 32 24h20" stroke="#1B1726" strokeWidth="4" />
          <circle cx="24" cy="42" r="20" fill="#1B1726" />
          <rect x="138" y="0" width={60} height={34} rx="10" fill="#FFF" />
          <rect x="138" y="50" width={60} height={34} rx="10" fill="#FFC83D" />
        </svg>
      </div>
    ),
  },
  {
    name: 'Close',
    bg: '#7FDDB0',
    corner: '24px 24px 120px 24px',
    text: 'Follow each deal to the end, and see which messages and channels bring in the money.',
    where: 'Deals, Reports',
    art: (
      <svg aria-hidden="true" width={230} height={84} viewBox="0 0 230 84" fill="none">
        <rect className="gr" x="4" y="50" width={32} height={34} rx="7" fill="#FFF" />
        <rect className="gr" x="46" y="28" width={32} height={56} rx="7" fill="#FFC83D" />
        <rect className="gr" x="88" y="6" width={32} height={78} rx="7" fill="#FF9B7A" />
        <path d="M146 84V4" stroke="#1B1726" strokeWidth="5" />
        <path className="bob" d="M148 6h38l-9 13 9 13h-38z" fill="#1B1726" />
      </svg>
    ),
  },
];
const WHO = [
  ['Freelancers', 'You need three good clients, not three thousand names. Find businesses with the exact problem you fix.'],
  ['Agencies', 'Run searches and automations for each client, and give every teammate a credit limit.'],
  ['Local services', 'See which shops, clinics and hotels near you just opened, or have no website yet.'],
  ['Sales teams', 'Know who changed job, raised money or visited your site this week, and write first.'],
];
const RULES = [
  ['M3 6h18v12H3zM3 7l9 7 9-7', 'Email', 'You can write first. Every message has a way to unsubscribe.'],
  ['M4 5h16v11H9l-5 4z', 'WhatsApp', 'Only people who said yes, or wrote to you.'],
  [
    'M9 17V5l10-2v12M9 17a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0M19 15a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0',
    'TikTok and Instagram',
    'Replies only, never cold messages.',
  ],
  [
    'M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1C11 20 4 13 4 5a1 1 0 0 1 1-1',
    'Phone',
    'Only people who asked for a call. The agent says it is an AI.',
  ],
];
const COSTS = [
  ['Search, score and save', 'Free'],
  ['Send an email', 'Free'],
  ['Show an email address', '1'],
  ['Write a message with AI', '1'],
  ['Research a lead with AI', '3'],
  ['Show a phone number', '8'],
];
const FAQ: [string, React.ReactNode][] = [
  [
    'Where do the leads come from?',
    'Public places: business listings, company websites and public social profiles. Each lead shows where it was found.',
  ],
  [
    'Do I pay if you find nothing?',
    'No. If there is no email or phone number, no credit is used. You also never pay twice for the same lead.',
  ],
  [
    'Will messages sound like a robot?',
    'You set the tone, the sign-off and the words to avoid. You can also approve every message before it goes out.',
  ],
  ['Can I bring my own list?', 'Yes. Paste names or choose a file. We check it for free, then fill in what is missing.'],
  [
    'What if someone does not want to hear from me?',
    <>
      {'They say stop once and every channel stops, for good. Anyone can also ask us to '}
      <Link href="/remove-me" style={{ color: '#1B1726', fontWeight: 600 }}>
        remove their details
      </Link>
      .
    </>,
  ],
];

export function Landing() {
  const [demo, setDemo] = React.useState('signals'),
    [play, setPlay] = React.useState(0),
    tabs = TABS.map(([k, name, c]) => {
      const on = demo === k;
      return {
        name,
        on,
        line: on ? c : '#4A4260',
        bg: on ? c : 'transparent',
        ink: on ? INK : '#FFFFFF',
        pick: () => setDemo(k),
      };
    }),
    plays = PLAYS.map(([text], i) => ({
      text,
      on: play === i,
      bg: play === i ? '#FFFFFF' : 'rgba(255, 255, 255, 0.35)',
      pick: () => setPlay(i),
    })),
    steps = PLAYS[play][1].map(([c, i, name, text, inside], n) => ({
      c: COL[c],
      icon: IC[i],
      name,
      text,
      pad: inside ? '44px' : '0px',
      gap: n ? '14px' : '0px',
    }));
  return (
    <Frame top="#FFC83D" end={<StartFree />}>
      <main>
        <section className="hero" style={{ background: '#FFC83D', overflow: 'hidden' }}>
          <div
            className="w"
            style={{
              paddingTop: '40px',
              paddingBottom: '64px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '44px 24px',
            }}
          >
            <div style={{ flex: '1 1 520px', minWidth: 0 }}>
              <h1
                className="g"
                style={{ fontWeight: 800, fontSize: 'clamp(46px, 6.4vw, 92px)', lineHeight: 0.95, letterSpacing: '-0.035em' }}
              >
                It finds them, writes to them and books the call.
              </h1>
              <p style={{ margin: '24px 0 30px', fontSize: '20px', maxWidth: '30em' }}>
                Leadyard looks up people and businesses who need what you sell, sends the messages, and hands you the ones who
                answer.
              </p>
              <div className="wr" style={{ gap: '12px' }}>
                <Link className="b p x" href="/signup">
                  Start free
                </Link>
                <a className="b x" href="#try" style={{ background: 'transparent', borderColor: '#1B1726' }}>
                  Try it below
                </a>
              </div>
              <p style={{ margin: '16px 0 0' }}>200 free credits. No card needed.</p>
            </div>
            <div
              aria-hidden="true"
              style={{ flex: '1 1 460px', maxWidth: '540px', position: 'relative', height: '520px', zIndex: 0 }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: '440px',
                  height: '440px',
                  margin: '-220px 0 0 -220px',
                  borderRadius: '50%',
                  background: '#1B1726',
                }}
              />
              <svg
                width={440}
                height={440}
                viewBox="0 0 440 440"
                fill="none"
                stroke="#4A4260"
                strokeWidth="2"
                style={{ position: 'absolute', left: '50%', top: '50%', margin: '-220px 0 0 -220px' }}
              >
                <circle cx="220" cy="220" r="70" />
                <circle cx="220" cy="220" r="135" />
                <circle cx="220" cy="220" r="198" />
              </svg>
              <div
                className="sp"
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: '396px',
                  height: '396px',
                  margin: '-198px 0 0 -198px',
                  borderRadius: '50%',
                  background: 'conic-gradient(from 0deg, rgba(255, 200, 61, 0) 280deg, rgba(255, 200, 61, 0.5) 360deg)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: '440px',
                  height: '440px',
                  margin: '-220px 0 0 -220px',
                  zIndex: 0,
                }}
              >
                {DOTS.map(([cls, left, top, size, corner, bg], i) => (
                  <span
                    key={i}
                    className={cls}
                    style={{
                      position: 'absolute',
                      left: left,
                      top: top,
                      width: size,
                      height: size,
                      borderRadius: corner,
                      background: bg,
                    }}
                  />
                ))}
              </div>
              <div
                className="bob"
                style={{
                  position: 'absolute',
                  background: '#FFFFFF',
                  borderRadius: '16px',
                  padding: '14px 18px',
                  boxShadow: '0 14px 34px rgba(27, 23, 38, 0.22)',
                  fontSize: '15px',
                  left: 0,
                  top: '34px',
                  width: '232px',
                }}
              >
                <div style={{ display: 'flex', gap: '11px', alignItems: 'center' }}>
                  <span
                    aria-hidden="true"
                    className="av"
                    style={{ background: '#FF9B7A', borderRadius: '50% 50% 7px 7px', color: '#1B1726' }}
                  >
                    GK
                  </span>
                  <div>
                    <strong style={{ fontWeight: 600 }}>Golden Kitchen</strong>
                    <br />
                    opened a second branch
                  </div>
                </div>
              </div>
              <div
                style={{
                  position: 'absolute',
                  background: '#C3B1FF',
                  borderRadius: '16px 16px 4px 16px',
                  padding: '14px 18px',
                  boxShadow: '0 14px 34px rgba(27, 23, 38, 0.22)',
                  fontSize: '15px',
                  right: '-6px',
                  top: '214px',
                  width: '218px',
                }}
              >
                <strong style={{ fontWeight: 600 }}>You, on WhatsApp</strong>
                <br />
                Here is the example we made for you.
              </div>
              <div
                className="bob"
                style={{
                  position: 'absolute',
                  background: '#7FDDB0',
                  borderRadius: '16px',
                  padding: '14px 18px',
                  boxShadow: '0 14px 34px rgba(27, 23, 38, 0.22)',
                  fontSize: '15px',
                  left: '26px',
                  bottom: '26px',
                  width: '250px',
                }}
              >
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <svg
                    aria-hidden="true"
                    width={30}
                    height={30}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ flex: 'none' }}
                  >
                    <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />
                  </svg>
                  <div>
                    <strong style={{ fontWeight: 600 }}>Meeting booked</strong>
                    <br />
                    Golden Kitchen, Thursday 11:00
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section id="try" style={{ background: '#1B1726', color: '#FFFFFF' }}>
          <div
            className="w"
            style={{ paddingTop: '84px', paddingBottom: '88px', display: 'flex', flexDirection: 'column', gap: '28px' }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: '18px 40px',
              }}
            >
              <h2
                className="g"
                style={{ fontWeight: 800, fontSize: 'clamp(36px, 4.6vw, 62px)', lineHeight: 1, maxWidth: '12em' }}
              >
                This is the app itself. Go on, click things.
              </h2>
              <div role="group" aria-label="Choose a screen" className="wr">
                {tabs.map((t, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={t.pick}
                    aria-pressed={t.on}
                    style={{
                      font: 'inherit',
                      fontWeight: 600,
                      minHeight: '44px',
                      padding: '8px 18px',
                      borderRadius: '12px',
                      border: `2px solid ${t.line}`,
                      background: t.bg,
                      color: t.ink,
                      cursor: 'pointer',
                    }}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
            <Demo start={demo} />
            <p style={{ margin: 0, color: '#D9D3E8' }}>Sample leads. Nothing you do here is sent to anyone.</p>
          </div>
        </section>
        <section>
          <div className="w" style={{ paddingTop: '104px', paddingBottom: '104px' }}>
            <h2
              className="g"
              style={{
                fontWeight: 800,
                fontSize: 'clamp(36px, 4.6vw, 62px)',
                lineHeight: 1,
                maxWidth: '13em',
                marginBottom: '44px',
              }}
            >
              From stranger to customer in four moves
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: '16px' }}>
              {MOVES.map((m, i) => (
                <article
                  key={i}
                  className="lift"
                  style={{
                    background: m.bg,
                    borderRadius: m.corner,
                    padding: '34px 38px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                    minHeight: '330px',
                    boxSizing: 'border-box',
                  }}
                >
                  <div style={{ height: '84px' }}>{m.art}</div>
                  <h3 className="g" style={{ fontWeight: 800, fontSize: '42px', lineHeight: 1 }}>
                    {m.name}
                  </h3>
                  <p style={{ margin: 0, fontSize: '18px', maxWidth: '28em' }}>{m.text}</p>
                  <p style={{ margin: 'auto 0 0', fontWeight: 600 }}>{m.where}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section style={{ background: '#FF9B7A' }}>
          <div
            className="w"
            style={{ paddingTop: '92px', paddingBottom: '92px', display: 'flex', flexWrap: 'wrap', gap: '44px 64px' }}
          >
            <div style={{ flex: '1 1 440px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '22px' }}>
              <h2 className="g" style={{ fontWeight: 800, fontSize: 'clamp(36px, 4.6vw, 62px)', lineHeight: 1 }}>
                Say it in a sentence. Watch it get built.
              </h2>
              <div
                role="group"
                aria-label="Example automations"
                style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
              >
                {plays.map((p, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={p.pick}
                    aria-pressed={p.on}
                    style={{
                      font: 'inherit',
                      fontSize: '18px',
                      textAlign: 'left',
                      color: '#1B1726',
                      cursor: 'pointer',
                      border: 0,
                      borderRadius: '16px',
                      padding: '18px 22px',
                      background: p.bg,
                    }}
                  >
                    “{p.text}”
                  </button>
                ))}
              </div>
            </div>
            <ol
              aria-label="The automation"
              style={{
                flex: '1 1 380px',
                minWidth: 0,
                listStyle: 'none',
                margin: 0,
                padding: 0,
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {steps.map((s, i) => (
                <li key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', paddingLeft: s.pad }}>
                  <span aria-hidden="true" style={{ width: '3px', height: s.gap, background: '#1B1726', marginLeft: '32px' }} />
                  <div
                    className="c"
                    style={{
                      border: 0,
                      borderRadius: '14px',
                      padding: '13px 18px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '14px',
                      width: '100%',
                      maxWidth: '380px',
                      boxSizing: 'border-box',
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        background: s.c,
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      <svg
                        width={19}
                        height={19}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#1B1726"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d={s.icon} />
                      </svg>
                    </span>
                    <span>
                      <strong style={{ fontWeight: 600, display: 'block' }}>{s.name}</strong>
                      <span style={{ fontSize: '15px', color: '#4A4458' }}>{s.text}</span>
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
        <section>
          <div
            className="w"
            style={{ paddingTop: '100px', paddingBottom: '100px', display: 'flex', flexWrap: 'wrap', gap: '36px 72px' }}
          >
            <h2 className="g" style={{ flex: '1 1 320px', fontWeight: 800, fontSize: 'clamp(36px, 4.2vw, 56px)', lineHeight: 1 }}>
              Who gets the most from it
            </h2>
            <div style={{ flex: '2 1 560px', borderTop: '2px solid #1B1726' }}>
              {WHO.map(([name, text], i) => (
                <div
                  key={i}
                  style={{
                    borderBottom: '2px solid #1B1726',
                    padding: '22px 0',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '6px 28px',
                  }}
                >
                  <h3 className="g" style={{ flex: '1 1 200px', fontSize: '26px', fontWeight: 700 }}>
                    {name}
                  </h3>
                  <p style={{ margin: 0, flex: '2 1 300px' }}>{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section style={{ background: '#C3B1FF' }}>
          <div
            className="w"
            style={{
              paddingTop: '88px',
              paddingBottom: '88px',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '36px 72px',
              alignItems: 'center',
            }}
          >
            <div style={{ flex: '1 1 400px' }}>
              <h2 className="g" style={{ fontWeight: 800, fontSize: 'clamp(36px, 4.6vw, 62px)', lineHeight: 1 }}>
                It plays by each app’s rules
              </h2>
              <p style={{ fontSize: '19px', maxWidth: '32em', margin: '18px 0 0' }}>
                Break the rules about who may speak first and an app can close your account. Leadyard builds them in, so you do
                not have to remember.
              </p>
            </div>
            <div style={{ flex: '1 1 440px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {RULES.map(([icon, name, text], i) => (
                <div
                  key={i}
                  style={{
                    background: '#FFFFFF',
                    borderRadius: '16px',
                    padding: '16px 20px',
                    display: 'flex',
                    gap: '16px',
                    alignItems: 'center',
                  }}
                >
                  <svg
                    aria-hidden="true"
                    width={28}
                    height={28}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ flex: 'none' }}
                  >
                    <path d={icon} />
                  </svg>
                  <div>
                    <strong style={{ fontWeight: 600 }}>{name}</strong>
                    <br />
                    {text}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section>
          <div
            className="w"
            style={{ paddingTop: '100px', paddingBottom: '100px', display: 'flex', flexWrap: 'wrap', gap: '36px 72px' }}
          >
            <div style={{ flex: '1 1 340px' }}>
              <h2 className="g" style={{ fontWeight: 800, fontSize: 'clamp(36px, 4.2vw, 56px)', lineHeight: 1 }}>
                You pay for people, not for looking
              </h2>
              <p style={{ fontSize: '19px', margin: '18px 0 24px' }}>
                Everything runs on credits, and you always see the price before you spend one.
              </p>
              <Link className="b p x" href="/pricing">
                See pricing
              </Link>
            </div>
            <dl style={{ flex: '1.4 1 460px', margin: 0, borderTop: '2px solid #1B1726' }}>
              {COSTS.map(([name, price], i) => (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: '20px',
                    borderBottom: '2px solid #1B1726',
                    padding: '13px 0',
                  }}
                >
                  <dt style={{ fontSize: '19px' }}>{name}</dt>
                  <dd className="g" style={{ fontWeight: 800, fontSize: '26px' }}>
                    {price}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
        <section style={{ background: '#A9D4FF' }}>
          <div
            className="w"
            style={{ paddingTop: '88px', paddingBottom: '88px', display: 'flex', flexWrap: 'wrap', gap: '32px 72px' }}
          >
            <h2 className="g" style={{ flex: '1 1 300px', fontWeight: 800, fontSize: 'clamp(36px, 4.2vw, 56px)', lineHeight: 1 }}>
              Fair questions
            </h2>
            <div style={{ flex: '2 1 540px', borderTop: '2px solid #1B1726' }}>
              {FAQ.map(([q, a], i) => (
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
