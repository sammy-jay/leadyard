// Lead types, filters, scoring and the words used to describe a lead. Shared by the UI and the engine.
import { ALLCITY, ALLKIND, PLACES } from './places.ts';
export const CITY = ['Lagos', 'Abuja', 'Accra', 'Nairobi', 'Port Harcourt'];
export const INDS = ['Restaurants', 'Hotels', 'Dental clinics', 'Real estate', 'Salons', 'Schools'],
  SECT = ['Fintech', 'E-commerce', 'Logistics', 'Health', 'Agriculture', 'Education', 'Property'];
export const SIZES = ['1 to 10', '11 to 50', '51 to 200', '201 to 500', '501 and up'],
  TECH = ['Shopify', 'WordPress', 'HubSpot', 'Paystack', 'Google Ads', 'Meta Pixel', 'Intercom'];
export const SIGK = ['Hiring', 'New branch', 'Changed job', 'Visited our site', 'Raised money', 'Bad review'];
export const hsh = (i: number, n: number) => ((Math.imul(i + 11, 2654435761) >>> 0) >>> 9) % n;
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
export const TYPES: Record<string, { name: string; cols: [string, string][]; f: [string, string, string[]][] }> = {
  ppl: {
    name: 'People',
    cols: [
      ['Name', 'name'],
      ['Job title', 'title'],
      ['Company', 'comp'],
      ['Industry', 'ind'],
      ['Company size', 'size'],
      ['City', 'city'],
      ['Email check', 'check'],
    ],
    f: [
      ['Level', 'level', ['Founder', 'Director', 'Head', 'Manager']],
      ['Department', 'dept', ['Marketing', 'Sales', 'Operations', 'Finance', 'Technology', 'Founders']],
      ['Industry', 'ind', SECT],
      ['Company size', 'size', SIZES],
      ['City', 'city', CITY],
      ['Signals', 'sig', ['Changed job', 'Hiring', 'Raised money', 'Visited our site']],
      ['Email check', 'check', ['Verified', 'Likely', 'Not found']],
      ['Tools they use', 'tech', TECH],
      ['Time in the job', 'time', ['Under 6 months', '6 months to 2 years', 'Over 2 years']],
    ],
  },
  cmp: {
    name: 'Companies',
    cols: [
      ['Company', 'name'],
      ['Industry', 'ind'],
      ['Size', 'size'],
      ['Team growth', 'grow'],
      ['Funding', 'fund'],
      ['City', 'city'],
      ['Tools', 'tk'],
    ],
    f: [
      ['Industry', 'ind', SECT],
      ['Size', 'size', SIZES],
      ['Team growth', 'growth', ['Growing fast', 'Growing', 'Steady', 'Shrinking']],
      ['Funding', 'fund', ['Bootstrapped', 'Seed', 'Series A', 'Series B']],
      ['Signals', 'sig', ['Hiring', 'Raised money', 'New branch', 'Visited our site']],
      ['City', 'city', CITY],
      ['Tools they use', 'tech', TECH],
    ],
  },
  biz: {
    name: 'Local businesses',
    cols: [
      ['Business', 'name'],
      ['Industry', 'ind'],
      ['City', 'city'],
      ['Website', 'site'],
      ['Rating', 'rate'],
      ['Booking', 'booking'],
    ],
    f: [
      ['Industry', 'ind', INDS],
      ['City', 'city', CITY],
      ['Website', 'site', ['No website', 'Slow', 'Good']],
      ['Online booking', 'booking', ['No online booking', 'Online booking']],
      ['Rating', 'stars', ['4.5 and up', '4.0 to 4.4', 'Below 4.0']],
      ['Number of reviews', 'revs', ['Over 200', '50 to 200', 'Under 50']],
      ['Signals', 'sig', ['New branch', 'Bad review', 'Hiring', 'Visited our site']],
      ['Active on', 'social', ['Instagram', 'TikTok', 'Facebook']],
    ],
  },
  soc: {
    name: 'Social profiles',
    cols: [
      ['Account', 'name'],
      ['Platform', 'plat'],
      ['Topic', 'ind'],
      ['Followers', 'fol'],
      ['Engagement', 'eng'],
      ['Last post', 'post'],
      ['City', 'city'],
    ],
    f: [
      ['Platform', 'plat', ['TikTok', 'Instagram', 'LinkedIn', 'YouTube']],
      ['Topic', 'ind', ['Beauty', 'Food', 'Fitness', 'Fashion', 'Tech']],
      ['Followers', 'range', ['Under 10,000', '10,000 to 50,000', 'Over 50,000']],
      ['Engagement', 'engr', ['High, over 4%', 'Average', 'Low, under 2%']],
      ['Last post', 'post', ['Today', 'This week', 'This month', 'Not lately']],
      ['Account type', 'kind', ['Business account', 'Creator account']],
      ['City', 'city', CITY],
    ],
  },
  web: {
    name: 'From websites',
    cols: [
      ['Contact', 'name'],
      ['Website', 'site'],
      ['Found on', 'page'],
      ['Role', 'role'],
    ],
    f: [
      ['Role', 'role', ['General', 'Sales', 'Support']],
      ['Found on', 'page', ['Contact page', 'Footer', 'About page']],
    ],
  },
};
export const APPS = [
  [
    'gm',
    'Gmail or Outlook',
    'Email',
    'Sending and reading email',
    'You can write first. Every email needs a way to unsubscribe.',
  ],
  ['wa', 'WhatsApp Business', 'Messaging', 'Messages and replies', 'Only people who opted in or wrote to you.'],
  ['tt', 'TikTok Business', 'Messaging', 'Answering direct messages', 'Replies only, within 48 hours.'],
  ['ig', 'Instagram', 'Messaging', 'Answering direct messages', 'Replies only.'],
  ['ph', 'Phone number', 'Calls', 'AI phone calls', 'Only people who agreed to a call.'],
  ['ca', 'Google Calendar', 'Tools', 'Booking meetings', 'No limits.'],
  ['gs', 'Google Sheets', 'Tools', 'Copying leads and results', 'No limits.'],
  ['ap', 'Your own API', 'Tools', 'Sending leads to your system', 'Uses your API key.'],
];
export const ST = {
  New: ['#E7EAF0', '#364054'],
  Contacted: ['#E3ECFF', '#1F49D6'],
  Replied: ['#FFEFD2', '#855000'],
  Meeting: ['#DFF5E8', '#08683E'],
  Customer: ['#08683E', '#FFFFFF'],
  'Not interested': ['#F0F1F4', '#5A6272'],
};
export const TN = { ppl: 'Person', cmp: 'Company', biz: 'Local business', soc: 'Social profile', web: 'Website contact' };
export const AV = ['#FFC83D', '#C3B1FF', '#FF9B7A', '#7FDDB0', '#A9D4FF', '#FFB3D1'];
export const WANT = {
  Interested: ['#DFF5E8', '#08683E'],
  Question: ['#E3ECFF', '#1F49D6'],
  'Not now': ['#FFEFD2', '#855000'],
  Stop: ['#FFE1E1', '#A12626'],
};
export const STAGE = ['Interested', 'Meeting', 'Proposal', 'Won', 'Lost'];
export const WHY: Record<string, string> = {
  Hiring: 'Growing teams buy new tools',
  'New branch': 'A new place needs customers fast',
  'Changed job': 'New leaders often change suppliers',
  'Visited our site': 'Already looking at what you sell',
  'Raised money': 'Has budget to spend',
  'Bad review': 'Has a problem you may be able to fix',
};
export const SIGTXT: Record<string, string> = {
  Hiring: 'is hiring for a sales role',
  'New branch': 'opened a second location',
  'Changed job': 'started a new job',
  'Visited our site': 'viewed your pricing page twice',
  'Raised money': 'announced new funding',
  'Bad review': 'got a 2-star review about slow replies',
};
export const num = (n: number) => n.toLocaleString('en');
export const plural = (n: number, w: string) => num(n) + ' ' + w + (n === 1 ? '' : 's');
export const naira = (n: number, cur = 'Naira (₦)') => (cur.match(/\((.+)\)/)?.[1] || '₦').replace(/^(KSh|AED)$/, '$1 ') + num(n);
export const ALLIND = [...INDS, ...SECT, 'Beauty', 'Food', 'Fitness', 'Fashion', 'Tech'];
/** Every industry a customer can pick, the ones of the design first. */
/** Sectors that people and companies can be looked up in. The last ones are not in the design. */
export const SECTORS = [...SECT, 'Software', 'Construction', 'Insurance', 'Marketing', 'Hospitality', 'Retail', 'Legal'];
export const EVERYIND = [...new Set([...ALLIND, ...ALLKIND, ...SECTORS])];

export interface Icp {
  ind: string[];
  city: string[];
  level: string[];
}
export type Row = Record<string, any>;
export interface Why {
  ok: boolean;
  text: string;
  p: string;
  ink: string;
}

/** How well a lead fits the ideal customer, 0 to 100, with the reasons behind it. */
export function scoreOf(r: Row, c: Icp): { n: number; why: Why[] } {
  const why: Why[] = [];
  let n = 15;
  const add = (ok: boolean, p: number, y: string, no: string) => {
    if (ok) n += p;
    if (ok || no) why.push({ ok, text: ok ? y : no, p: ok ? '+' + p : '0', ink: ok ? '#08683E' : '#5A6272' });
  };
  if (r.ty === 'web')
    return { n: 40, why: [{ ok: true, text: 'Taken straight from a website, not checked yet', p: '', ink: '#5A6272' }] };
  if (c.ind.length)
    add(
      c.ind.includes(r.ind),
      30,
      r.ind + ' is one of your industries',
      (r.ind || 'Their industry') + ' is not one of your industries',
    );
  else add(false, 0, '', 'You have not picked your industries yet');
  if (c.city.length) add(c.city.includes(r.city), 15, 'Based in ' + r.city, (r.city || 'Their city') + ' is outside your cities');
  else add(false, 0, '', 'You have not picked your cities yet');
  if (r.ty === 'ppl') add(c.level.includes(r.level), 15, 'Can make the decision', 'May need someone else to approve');
  if (r.ty === 'biz')
    add(
      r.site === 'Slow' || r.site === 'No website',
      15,
      r.site === 'Slow' ? 'Website is slow' : 'Has no website',
      r.site === 'Good' ? 'Already has a good website' : 'Website not checked yet',
    );
  if (r.ty === 'cmp') add(r._grow > 5, 15, 'Team grew ' + r.grow + ' this year', 'Team is not growing');
  if (r.ty === 'soc') add(r._eng >= 4, 15, 'Followers respond a lot', 'Followers rarely respond');
  if (r.ty === 'ppl') add(r.check === 'Verified', 5, 'Email address is verified', 'Email address is not verified');
  add(!!r.email, 5, 'Email address available', 'No email address found');
  add(!!r.sig, 10, r.sig ? 'Signal: ' + r.sig.toLowerCase() : '', '');
  return { n: Math.min(100, n), why };
}
export const tier = (n: number): [string, string, string] =>
  n >= 75 ? ['Strong', '#DFF5E8', '#08683E'] : n >= 55 ? ['Good', '#E6F0FF', '#1F49D7'] : ['Weak', '#F0F1F4', '#5A6272'];

export const subOf = (r: Row): string =>
  r.ty === 'ppl'
    ? [r.title, r.comp].filter(Boolean).join(', ')
    : r.ty === 'cmp'
      ? r.ind + (r.size ? ', ' + r.size + ' people' : '')
      : r.ty === 'biz'
        ? r.ind + ', ' + r.city
        : r.ty === 'soc'
          ? r.plat + (r.fol ? ', ' + r.fol + ' followers' : '')
          : r.site || '';

export const has = (r: Row, k: string, o: string) => (Array.isArray(r[k]) ? r[k].includes(o) : r[k] === o);
export type Filters = Record<string, { in: string[]; out: string[] }>;
export const fits = (r: Row, f: Filters, skip?: string) =>
  Object.keys(f).every(
    (k) => k === skip || ((!f[k].in.length || f[k].in.some((o) => has(r, k, o))) && !f[k].out.some((o) => has(r, k, o))),
  );

/** Other words people use for a kind of business. */
const ALSO: Record<string, RegExp> = {
  Hotels: / (guest ?houses?|resorts?|lodges?) /,
  Restaurants: / (cafe|cafes|eatery|eateries|food places?) /,
  'Dental clinics': / dentists? /,
  Clinics: / (hospitals?|doctors?) /,
  Pharmacies: / (chemists?|drug ?stores?) /,
  Salons: / (barbers?|barbershops?|spas?|hairdressers?) /,
  'Law firms': / (lawyers?|attorneys?) /,
  'Real estate': / (realtors?|estate agents?|property (agents?|developers?)) /,
  'Event planners': / (event (cent(er|re)s?|planners?|halls?)|caterers?|wedding planners?) /,
  'Building companies': / (builders?|construction( compan(y|ies))?|architects?|contractors?) /,
  'IT companies': / (software|web design(ers?)?|tech|it) (compan(y|ies)|agenc(y|ies)|firms?) /,
  'Logistics companies': / (logistics|couriers?|haulage|delivery compan(y|ies)) /,
  'Printing companies': / (printers?|print shops?|printing( press(es)?)?) /,
  Laundries: / (laundry|laundromats?|dry ?cleaners?) /,
  Supermarkets: / (grocer(y|ies)|grocery stores?|minimarts?) /,
  Gyms: / (fitness|gym) (cent(er|re)s?|studios?|clubs?) /,
  Accountants: / (accounting firms?|auditors?) /,
  'Car repair': / (mechanics?|garages?) /,
  Boutiques: / (clothing|clothes|fashion) (shops?|stores?) /,
  'Electronics shops': / (phone|computer|electronics?) (shops?|stores?) /,
};
/** Words that say nothing about who is meant. */
const FILLER = new Set(
  'find search show me get all any the a an of for some new local best top good business businesses company companies lead leads list website websites site online their that who which are is have has having do dont and or please i want need'.split(
    ' ',
  ),
);
export interface Asked {
  type: string;
  f: Filters;
  /** What is left when no filter covers it, for example "event halls". Looked for as a word. */
  word: string;
  /** A company's own address, to find the people who work there. */
  site: string;
  /** A place that was named but that we do not cover. */
  place: string;
}
/** Turns a sentence such as "hotels in Abuja with no website" into a lead type and filters. `on` is the type to use when the words do not say. */
export function readSearch(text: string, on = 'biz'): Asked {
  const site =
      text
        .toLowerCase()
        .match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/)?.[0]
        ?.replace(/^www\./, '') || '',
    t =
      ' ' +
      text
        .toLowerCase()
        .replace(site || /$^/, ' ')
        .replace(/[’‘]/g, "'")
        .replace(/[,.;:!?]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() +
      ' ',
    f: Filters = {};
  const biz =
      Object.values(ALSO).some((x) => x.test(t)) ||
      ALLKIND.some((k) => t.includes(' ' + k.toLowerCase().replace(/(ies|s)$/, ''))),
    type = /tiktok|instagram|youtube|linkedin|creator|influencer|follower/.test(t)
      ? 'soc'
      : /founder|director|managers?|head of|heads|ceo|people|leader|staff|employee/.test(t) || site
        ? 'ppl'
        : /compan|startup|funding|series|growing/.test(t) && !biz
          ? 'cmp'
          : biz
            ? 'biz'
            : on,
    hits: string[] = [];
  TYPES[type].f.forEach(([, k, os0]) => {
    const os = k === 'city' ? ALLCITY : k === 'ind' ? (type === 'biz' ? ALLKIND : type === 'soc' ? os0 : SECTORS) : os0;
    const hit = os.filter((o) => {
      const l = o.toLowerCase(),
        one = l.endsWith('ies') ? l.slice(0, -3) + 'y' : l.endsWith('s') && l.length > 3 ? l.slice(0, -1) : l;
      return (
        t.includes(' ' + l + ' ') ||
        t.includes(' ' + one + ' ') ||
        t.includes(' ' + one + 's ') ||
        (l === 'real estate' && t.includes('estate')) ||
        (type === 'biz' && !!ALSO[o]?.test(t))
      );
    });
    if (k === 'ind' && hit.includes('Dental clinics')) hit.splice(0, 99, ...hit.filter((o) => o !== 'Clinics'));
    if (k === 'site' && /(no|without a?|don't have a?)\s*website/.test(t)) hit.splice(0, 9, 'No website');
    if (k === 'sig' && /hiring/.test(t) && os.includes('Hiring') && !hit.includes('Hiring')) hit.push('Hiring');
    if (k === 'growth' && /growing fast|fast growing/.test(t)) hit.splice(0, 9, 'Growing fast');
    if (hit.length) f[k] = { in: hit, out: [] };
    hits.push(...hit.map((o) => o.toLowerCase()));
  });
  // "in Berlin": a place, unless it is one of the filters above. A country stands for its biggest cities.
  let place =
    t.match(/ (?:in|near|around|at) ([a-z' -]+?) (?=with |without |that |who |which |on |hiring |having |$)/)?.[1] || '';
  if (place) {
    const land = Object.keys(PLACES).filter((c) => PLACES[c][2].toLowerCase() === place.replace(/^the /, ''));
    if (land.length && !f.city) f.city = { in: land.slice(0, 3), out: [] };
    if (land.length || f.city || hits.some((h) => place.includes(h.replace(/(ies|s)$/, '')))) place = '';
  }
  const word =
    type !== 'soc' && !f.ind
      ? t
          .replace(/ (?:in|near|around|at) .*$/, ' ')
          .replace(/ (?:with|without|that|who) .*$/, ' ')
          .split(' ')
          .filter((w) => w.length > 2 && !FILLER.has(w) && !hits.some((h) => h.includes(w.replace(/s$/, ''))))
          .filter((w) => type === 'biz' || !/founder|director|manager|head|ceo|people|leader|startup|grow|staff|employee/.test(w))
          .map((w) => w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1'))
          .join(' ')
          .slice(0, 80)
      : '';
  return { type, f, word, site: type === 'ppl' ? site : '', place: place.replace(/(^|[ -])[a-z]/g, (x) => x.toUpperCase()) };
}

export interface Voice {
  sell: string;
  sign: string;
  ban: string;
}
/** The opening line that shows we looked at them before writing. */
export function noticed(r: Row): string {
  if (r.ty === 'biz')
    return r.site === 'No website'
      ? 'I looked for ' +
          r.name +
          ' online and could not find a website' +
          (r._rate >= 4.2 ? ', even though people rate you ' + r.rate.split(' ')[0] : '') +
          '.'
      : r.site === 'Slow'
        ? 'The ' + r.name + ' website took a while to open on my phone.'
        : 'I came across ' + r.name + ' while looking for ' + r.ind.toLowerCase() + ' in ' + r.city + '.';
  if (r.ty === 'ppl')
    return r.sig === 'Changed job'
      ? 'Congratulations on the new role at ' + r.comp + '.'
      : 'I saw that you lead ' + (!r.dept || r.dept === 'Founders' ? 'the team' : r.dept.toLowerCase()) + ' at ' + r.comp + '.';
  if (r.ty === 'cmp')
    return r.sig ? 'I noticed that ' + r.name + ' ' + SIGTXT[r.sig] + '.' : 'I have been following ' + r.name + '.';
  if (r.ty === 'soc')
    return 'I enjoy your ' + (r.ind || '').toLowerCase() + ' posts, and I saw people asking for prices in the comments.';
  return 'I found this address on ' + r.site + '.';
}
export function draftFor(r: Row, tone: string, ch: string, v: Voice): string {
  const who = r.ty === 'ppl' ? r.name.split(' ')[0] : '';
  const hi =
    tone === 'Formal'
      ? 'Dear ' + (who || r.name + ' team')
      : tone === 'Short'
        ? 'Hi' + (who ? ' ' + who : '')
        : 'Hello' + (who ? ' ' + who : '');
  const offer = v.sell
    ? 'We offer ' + v.sell.charAt(0).toLowerCase() + v.sell.slice(1).replace(/\.$/, '') + '.'
    : 'We help with exactly that.';
  return (
    hi +
    ',\n\n' +
    noticed(r) +
    ' ' +
    offer +
    (tone === 'Short'
      ? ' Want to see an example?'
      : '\n\n' +
        (tone === 'Formal'
          ? 'May I send you a short example prepared for you?'
          : 'Could I send you a short example? It takes two minutes to look at.')) +
    (ch === 'Email' && v.sign ? '\n\n' + v.sign : '')
  );
}
export const banned = (ban: string) =>
  ban
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
export const plurals = (n: number, one: string, many: string) => num(n) + ' ' + (n === 1 ? one : many);
