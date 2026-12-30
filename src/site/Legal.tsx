// Privacy and Terms. The words are a draft: have a lawyer check them before real customers arrive.
import React from 'react';
import Link from 'next/link';
import { Frame } from './Frame';
import type { Site } from '../../server/site.ts';

type Parts = [name: string, text: React.ReactNode][];
const slug = (s: string) => s.toLowerCase().replace(/ /g, '-');
const providers = (site: Site) =>
  /^https?:/.test(site.providers) ? (
    <a href={site.providers}>{site.providers.replace(/^https?:\/\//, '')}</a>
  ) : (
    site.providers || '[LINK]'
  );
const privacy = (site: Site): Parts => [
  [
    'Who we are',
    <>
      {'Leadyard is run by '}
      {site.company || '[COMPANY NAME]'}
      {', registered at '}
      {site.address || '[ADDRESS]'}
      {'. For anything about your data, write to '}
      {site.privacy || '[PRIVACY EMAIL]'}.
    </>,
  ],
  [
    'If you have an account',
    <>
      We keep your name, email, business details, team, settings, and the leads and messages you create. We use them to run the
      service, bill you and help you when something goes wrong.
    </>,
  ],
  [
    'If a customer found you',
    <>
      We may hold your business contact details, job title, company, public social profile and public signals such as a new
      branch. They come from public listings, company websites and public profiles. Our customers use them to contact you about
      their products.
    </>,
  ],
  [
    'Your choices',
    <>
      {'You can ask what we hold about you, correct it, or have it deleted. You do not need an account. Use '}
      <Link href="/remove-me">Remove my details</Link>
      {' or write to '}
      {site.privacy || '[PRIVACY EMAIL]'}.
    </>,
  ],
  [
    'AI',
    <>
      We use AI to score leads, research public information and draft messages. A customer chooses what is sent. We do not use AI
      to make legal or similarly serious decisions about anyone.
    </>,
  ],
  [
    'Who else sees it',
    <>
      {'Companies that help us run the service, such as hosting, email, messaging and AI providers. The current list is at '}
      {providers(site)}. We do not sell account data.
    </>,
  ],
  [
    'How long we keep it',
    <>
      {'Account data for as long as you have an account, then '}
      {site.keepAccount || '[PERIOD]'}
      {'. Lead records for '}
      {site.keepLeads || '[PERIOD]'}
      {' after they were last checked. Removal requests are kept in scrambled form so we can honour them.'}
    </>,
  ],
  ['Changes', <>If we change something important, we will email customers before it takes effect.</>],
];
const terms = (site: Site): Parts => [
  [
    'Using Leadyard',
    <>
      You need to be an adult and allowed to act for your business. Keep your password safe. You are responsible for what your
      team does in your account.
    </>,
  ],
  [
    'Contacting people',
    <>
      You decide who to contact, so you are responsible for following the law and the rules of each channel. Say who you are,
      honour every request to stop, and message on WhatsApp only when someone has agreed or written to you.
    </>,
  ],
  [
    'What is not allowed',
    <>
      Spam, scams, harassment, pretending to be someone else, collecting data about children, tracking private individuals, and
      selling the data on. We may pause an account that does any of this.
    </>,
  ],
  [
    'Credits and payment',
    <>
      {
        'Credits are used when we show contact details or run paid AI features, and the price is shown first. Plans renew each month until you cancel. '
      }
      {site.refund || '[REFUND RULE]'} {site.rollover || '[ROLLOVER RULE]'}
    </>,
  ],
  [
    'Accuracy',
    <>
      We work to keep leads correct, but people change jobs and numbers. We cannot promise that every record is right, or that you
      will win a certain number of customers.
    </>,
  ],
  ['Your content', <>Your lists, messages and notes stay yours. You let us store and process them so the service can work.</>],
  [
    'Ending it',
    <>
      {'You can cancel in Settings at any time and download your data first. We delete it after '}
      {site.keepAccount || '[PERIOD]'}.
    </>,
  ],
  [
    'Our responsibility',
    <>
      {site.liability || '[LIABILITY WORDING FROM YOUR LAWYER]'}
      {'. These terms follow the laws of '}
      {site.country || '[COUNTRY]'}.
    </>,
  ],
];
const Legal = ({ top, title, lead, parts, date }: { top: string; title: string; lead: string; parts: Parts; date: string }) => (
  <Frame top={top}>
    <main>
      <section style={{ background: top }}>
        <div className="w" style={{ paddingTop: '48px', paddingBottom: '60px' }}>
          <h1 className="g" style={{ fontWeight: 800, fontSize: 'clamp(46px, 6vw, 84px)', lineHeight: 0.95 }}>
            {title}
          </h1>
          <p style={{ fontSize: '20px', maxWidth: '36em', margin: '18px 0 0' }}>{lead}</p>
          <p style={{ margin: '18px 0 0', fontWeight: 600 }}>
            {date ? `Last changed ${date}.` : 'Draft for legal review. Last changed [DATE].'}
          </p>
        </div>
      </section>
      <section>
        <div
          className="w"
          style={{ paddingTop: '56px', paddingBottom: '88px', display: 'flex', flexWrap: 'wrap', gap: '32px 72px' }}
        >
          <nav aria-label="On this page" style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column' }}>
            {parts.map(([name], i) => (
              <a key={i} href={`#${slug(name)}`} style={{ color: '#1B1726', padding: '7px 0' }}>
                {name}
              </a>
            ))}
          </nav>
          <div style={{ flex: '3 1 540px', maxWidth: '720px', display: 'flex', flexDirection: 'column', gap: '36px' }}>
            {parts.map(([name, text], i) => (
              <section key={i} id={slug(name)}>
                <h2 className="g" style={{ fontWeight: 700, fontSize: '30px', marginBottom: '10px' }}>
                  {name}
                </h2>
                <p style={{ margin: 0, fontSize: '18px' }}>{text}</p>
              </section>
            ))}
          </div>
        </div>
      </section>
    </main>
  </Frame>
);
export const Privacy = ({ site }: { site: Site }) => (
  <Legal
    top="#7FDDB0"
    title="Privacy"
    lead="What we collect, why, and how to make us stop. This covers both our customers and the people our customers find."
    parts={privacy(site)}
    date={site.legalDate}
  />
);
export const Terms = ({ site }: { site: Site }) => (
  <Legal
    top="#A9D4FF"
    title="Terms"
    lead="The deal between you and us, in words you can read."
    parts={terms(site)}
    date={site.legalDate}
  />
);
