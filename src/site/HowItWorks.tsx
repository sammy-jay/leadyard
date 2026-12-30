import React from 'react';
import { Frame, StartFree } from './Frame';

const LEADS = [
  ['#FFB3D1', 'GK', 'Golden Kitchen', 'Opened a second branch today', '90'],
  ['#FF9B7A', 'AK', 'Amber Kitchen', 'No website, Lagos', '85'],
  ['#FFC83D', 'TG', 'Tamarind Grill', 'No website, Port Harcourt', '70'],
];
const STORY = [
  ['#7FDDB0', 'Meeting booked', 'Friday'],
  ['#FFC83D', 'Replied on email', 'Thursday'],
  ['#FF9B7A', 'First email sent', 'Monday'],
  ['#C3B1FF', 'Saved to Restaurants', 'Monday'],
];
const CHAT: [React.CSSProperties['alignSelf'], string, string, string][] = [
  ['flex-start', '#F0EDF6', '16px 16px 16px 4px', 'This looks good. Can people order from it?'],
  ['flex-end', '#C3B1FF', '16px 16px 4px 16px', 'Yes, orders come straight to your WhatsApp. Is Friday at 11 good for a call?'],
  ['flex-start', '#F0EDF6', '16px 16px 16px 4px', 'Friday works.'],
];
const BARS = [
  ['WhatsApp', '100%', '#FF9B7A', '64'],
  ['TikTok', '69%', '#FFC83D', '44'],
  ['Email', '22%', '#C3B1FF', '14'],
];
interface Part {
  bg: string;
  name: string;
  text: string;
  points: [string, string][];
  pictureFirst?: boolean;
  children: React.ReactNode;
}
function Chapter(p: Part) {
  const words = (
      <div style={{ flex: '1 1 420px', minWidth: 0 }}>
        <h2 className="g" style={{ fontWeight: 800, fontSize: 'clamp(44px, 6vw, 80px)', lineHeight: 0.95 }}>
          {p.name}
        </h2>
        <p style={{ fontSize: '20px', margin: '16px 0 22px', maxWidth: '30em' }}>{p.text}</p>
        {p.points.map(([head, more], i) => (
          <p key={i} style={{ margin: '0 0 12px', maxWidth: '34em' }}>
            <strong style={{ fontWeight: 600 }}>{head}</strong> {more}
          </p>
        ))}
      </div>
    ),
    picture = (
      <div style={{ flex: '1 1 420px', minWidth: 0 }}>
        <div
          style={{
            background: '#FFFFFF',
            borderRadius: '22px',
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          {p.children}
        </div>
      </div>
    );
  return (
    <section style={{ background: p.bg }}>
      <div
        className="w"
        style={{
          paddingTop: '84px',
          paddingBottom: '84px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '44px 72px',
        }}
      >
        {p.pictureFirst ? picture : words}
        {p.pictureFirst ? words : picture}
      </div>
    </section>
  );
}
export const HowItWorks = () => (
  <Frame top="#FFFFFF" end={<StartFree bg="#FFFFFF" bar="#C3B1FF" />}>
    <main>
      <section>
        <div className="w" style={{ paddingTop: '60px', paddingBottom: '72px' }}>
          <h1
            className="g"
            style={{
              fontWeight: 800,
              fontSize: 'clamp(46px, 6.4vw, 92px)',
              lineHeight: 0.95,
              letterSpacing: '-0.035em',
              maxWidth: '11em',
            }}
          >
            One lead, from first search to signed deal
          </h1>
          <p style={{ fontSize: '20px', maxWidth: '34em', margin: '24px 0 0' }}>
            Follow Golden Kitchen, a made-up restaurant, through every part of Leadyard.
          </p>
        </div>
      </section>
      <Chapter
        bg="#FFC83D"
        name="Find"
        text={
          'You sell websites, so you type “restaurants with no website”. Leadyard sets the filters and puts the best matches on top.'
        }
        points={[
          ['Fit score.', 'Each lead is scored against the customer you describe, with the reasons shown.'],
          ['Ready to buy.', 'See who opened a branch, changed job, or looked at your prices.'],
          ['Import a list.', 'Bring names you already have and fill in what is missing.'],
        ]}
      >
        <div style={{ border: '2px solid #1B1726', borderRadius: '12px', padding: '12px 16px' }}>restaurants with no website</div>
        {LEADS.map(([bg, ini, name, why, score], i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '13px' }}>
            <span aria-hidden="true" className="av" style={{ background: bg, borderRadius: '50% 50% 7px 7px', color: '#1B1726' }}>
              {ini}
            </span>
            <div style={{ flexGrow: 1 }}>
              <strong style={{ fontWeight: 600 }}>{name}</strong>
              <div style={{ fontSize: '15px', color: '#4A4458' }}>{why}</div>
            </div>
            <strong className="g" style={{ fontSize: '26px' }}>
              {score}
            </strong>
          </div>
        ))}
      </Chapter>
      <Chapter
        bg="#C3B1FF"
        name="Keep"
        text="You save Golden Kitchen. From now on, everything that happens with them is in one place."
        points={[
          ['Lists that fill themselves.', '“Gone quiet” and “Best ones to write to” update as things change.'],
          ['Next step.', 'Each lead comes with a suggestion, so nobody is forgotten.'],
          ['Notes and history.', 'Your whole team sees the same story.'],
        ]}
        pictureFirst
      >
        <strong className="g" style={{ fontSize: '24px' }}>
          Golden Kitchen
        </strong>
        {STORY.map(([bg, what, day], i) => (
          <div key={i} style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
            <span aria-hidden="true" style={{ width: '14px', height: '14px', borderRadius: '50%', background: bg }} />
            <span style={{ flexGrow: 1 }}>{what}</span>
            <span style={{ color: '#4A4458' }}>{day}</span>
          </div>
        ))}
      </Chapter>
      <Chapter
        bg="#FF9B7A"
        name="Reach out"
        text="Your automation writes to them. When they answer, it lands in your inbox with a reply already drafted."
        points={[
          ['One sentence to build.', 'Describe what should happen, then change any block.'],
          ['Every channel together.', 'Email, WhatsApp, TikTok, Instagram and calls share one inbox.'],
          ['You stay in charge.', 'Approve each message, or let it run inside your limits.'],
        ]}
      >
        {CHAT.map(([side, bg, corner, text], i) => (
          <p
            key={i}
            style={{ margin: 0, alignSelf: side, background: bg, borderRadius: corner, padding: '13px 18px', maxWidth: '80%' }}
          >
            {text}
          </p>
        ))}
      </Chapter>
      <Chapter
        bg="#7FDDB0"
        name="Close"
        text="The call goes well. You move the deal along until it is won, and the reports show what got you there."
        points={[
          ['Deals board.', 'See what each sale is worth and which ones have gone cold.'],
          ['Reports that suggest.', 'Best time to send, best channel, and one button to change it.'],
          ['Credits you can trace.', 'Know what each meeting cost you.'],
        ]}
        pictureFirst
      >
        <strong style={{ fontWeight: 600 }}>Replies for every 100 messages</strong>
        <div aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {BARS.map(([name, width, bg, n], i) => (
            <div
              key={i}
              style={{ display: 'grid', gridTemplateColumns: '96px minmax(0, 1fr) 48px', gap: '12px', alignItems: 'center' }}
            >
              <span>{name}</span>
              <span style={{ display: 'block', height: '24px', width: width, background: bg, borderRadius: '0 8px 8px 0' }} />
              <strong style={{ fontWeight: 600, textAlign: 'right' }}>{n}</strong>
            </div>
          ))}
        </div>
        <span style={{ fontSize: '15px', color: '#4A4458' }}>Example figures from the demo account.</span>
      </Chapter>
    </main>
  </Frame>
);
