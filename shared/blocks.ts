// Automation blocks, ready-made recipes, and the plain-language parser. Shared by the canvas and the engine.
export type Values = Record<string, any>;
export interface Node {
  id: string;
  k: string;
  x: number;
  y: number;
  v: Values;
}
export interface Edge {
  a: string;
  p: string | number;
  b: string;
}
export interface Graph {
  nodes: Node[];
  edges: Edge[];
}
export interface Block {
  g: number;
  name: string;
  icon: string;
  app?: string;
  c?: number;
  f: [string, string, string | string[]][];
  note?: string;
}
export interface Play {
  name: string;
  cat: string;
  text: string;
}
export const IC = {
  home: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6',
  find: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M16 16l5 5',
  lists: 'M4 5h16M4 12h16M4 19h10',
  signals:
    'M12 12h.01M8.500 15.500a5 5 0 0 1 0-7M15.500 8.500a5 5 0 0 1 0 7M5.600 18.400a9 9 0 0 1 0-12.800M18.400 5.600a9 9 0 0 1 0 12.800',
  enrich: 'M12 3v18M3 12h18M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2',
  inbox: 'M4 5h16v14H4zM4 14h5l1.500 2h3L15 14h5',
  tasks: 'M4 4h16v16H4zM8 12l3 3 5-6',
  autos: 'M4 3h7v6H4zM13 15h7v6h-7zM7.500 9v9H13',
  deals: 'M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z',
  reports: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  credits:
    'M12 4c4.400 0 8 1.300 8 3s-3.600 3-8 3-8-1.300-8-3 3.600-3 8-3M4 7v10c0 1.700 3.600 3 8 3s8-1.300 8-3V7M4 12c0 1.700 3.600 3 8 3s8-1.300 8-3',
  conn: 'M9 7V3M15 7V3M6 7h12v4a6 6 0 0 1-12 0zM12 17v4',
  list: 'M4 6h10M4 12h10M4 18h6M18 11v8M14 15h8',
  reply: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6',
  chat: 'M4 5h16v11H9l-5 4z',
  clock: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17M12 7.500V12l3 2',
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
  phone: 'M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1C11 20 4 13 4 5a1 1 0 0 1 1-1',
  play: 'M9 17V5l10-2v12M9 17a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0M19 15a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0',
  cam: 'M4 4h16v16H4zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M17 7h.01',
  split: 'M12 3v6M12 9l-6 6v6M12 9l6 6v6',
  ab: 'M6 20V9l6-5 6 5v11M6 13h12',
  pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  sort: 'M4 6h16M7 12h10M10 18h4',
  tag: 'M4 4h8l8 8-8 8-8-8zM8 8h.01',
  sheet: 'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16',
  hook: 'M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6zM4 17h16M10 20.500h4',
  star: 'M12 4l2.500 5.200 5.500.800-4 4 1 5.700-5-2.700-5 2.700 1-5.700-4-4 5.500-.800z',
  form: 'M5 3h14v18H5zM8 8h8M8 12h8M8 16h4',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  gate: 'M5 12l4 4 10-10',
  admin: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5',
  eye: 'M2 12c3-5 6.500-7 10-7s7 2 10 7c-3 5-6.500 7-10 7s-7-2-10-7M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5',
};
export const PRICE = { email: 1, phone: 8, enrich: 2, ai: 1, research: 3 };
const NOTE = 'Words in {curly brackets} are filled in for each lead.';
// g: 0 start, 1 find and check, 2 message, 3 decide, 4 update
export const K: Record<string, Block> = {
  tList: { g: 0, name: 'Lead added to a list', icon: IC.list, f: [['list', 'Which list', ['Any list']]] },
  tSig: {
    g: 0,
    name: 'Someone is ready to buy',
    icon: IC.signals,
    f: [
      [
        'sig',
        'Which signal',
        ['Any signal', 'Hiring', 'New branch', 'Changed job', 'Visited our site', 'Raised money', 'Bad review'],
      ],
    ],
  },
  tForm: { g: 0, name: 'Website form filled in', icon: IC.form, f: [['msg', 'Form name', 'text']] },
  tReply: {
    g: 0,
    name: 'Lead replies',
    icon: IC.reply,
    f: [['on', 'On which channel', ['Any channel', 'Email', 'WhatsApp', 'TikTok', 'Instagram']]],
  },
  tTik: { g: 0, name: 'New TikTok message', icon: IC.play, app: 'tt', f: [['has', 'Only if it mentions (optional)', 'text']] },
  tIg: { g: 0, name: 'New Instagram message', icon: IC.cam, app: 'ig', f: [['has', 'Only if it mentions (optional)', 'text']] },
  tTime: {
    g: 0,
    name: 'On a schedule',
    icon: IC.clock,
    f: [['every', 'Run', ['Every day at 08:00', 'Every Monday at 08:00', 'First day of the month']]],
  },
  find: {
    g: 1,
    name: 'Find new leads',
    icon: IC.find,
    c: 1,
    f: [
      ['msg', 'Describe who to look for', 'area'],
      ['n', 'How many each time', ['10', '25', '50']],
    ],
    note: 'Skips anyone already in your lists.',
  },
  enrich: {
    g: 1,
    name: 'Fill in missing details',
    icon: IC.enrich,
    c: 2,
    f: [['want', 'Look for', ['Email', 'Phone', 'Email and phone', 'Company details']]],
  },
  research: {
    g: 1,
    name: 'Research with AI',
    icon: IC.eye,
    c: 3,
    f: [['msg', 'What should it find out?', 'area']],
    note: 'Reads the lead’s website and posts. Use the answer later as {research}.',
  },
  score: {
    g: 1,
    name: 'Score the fit',
    icon: IC.star,
    c: 0,
    f: [['min', 'Continue only above', ['Any score', '50', '70', '85']]],
    note: 'Uses the ideal customer you set in Search.',
  },
  email: {
    g: 2,
    name: 'Send email',
    icon: IC.mail,
    app: 'gm',
    c: 0,
    f: [
      ['sub', 'Subject', 'text'],
      ['msg', 'Message', 'area'],
    ],
    note: NOTE,
  },
  wa: {
    g: 2,
    name: 'Send WhatsApp',
    icon: IC.chat,
    app: 'wa',
    c: 1,
    f: [['msg', 'Message', 'area']],
    note: 'Sent only to people who opted in or wrote to you first. Others skip this block.',
  },
  tt: {
    g: 2,
    name: 'Reply on TikTok',
    icon: IC.play,
    app: 'tt',
    c: 0,
    f: [['msg', 'Message', 'area']],
    note: 'TikTok allows replies within 48 hours of their last message. You cannot message them first.',
  },
  ig: {
    g: 2,
    name: 'Reply on Instagram',
    icon: IC.cam,
    app: 'ig',
    c: 0,
    f: [['msg', 'Message', 'area']],
    note: 'Replies only, to people who messaged you.',
  },
  call: {
    g: 2,
    name: 'AI phone call',
    icon: IC.phone,
    app: 'ph',
    c: 10,
    f: [['msg', 'What the agent should say and ask', 'area']],
    note: 'The agent says it is an AI when the call starts.',
  },
  aiw: {
    g: 2,
    name: 'Write with AI',
    icon: IC.pen,
    c: 1,
    f: [['msg', 'What should it write?', 'area']],
    note: 'Use the result in the next message as {ai text}.',
  },
  gate: { g: 3, name: 'Wait for my approval', icon: IC.gate, f: [['to', 'Ask me in', ['Tasks', 'Email', 'WhatsApp']]] },
  wait: {
    g: 3,
    name: 'Wait',
    icon: IC.clock,
    f: [['for', 'How long', ['1 hour', '1 day', '2 days', '3 days', '5 days', '1 week']]],
  },
  cond: {
    g: 3,
    name: 'Yes or no check',
    icon: IC.split,
    f: [
      [
        'q',
        'Check if',
        [
          'They replied',
          'They opened the email',
          'They clicked a link',
          'They have a phone number',
          'They have no website',
          'AI thinks they are interested',
          'Fit score is above 70',
        ],
      ],
    ],
  },
  ab: {
    g: 3,
    name: 'Test two versions',
    icon: IC.ab,
    f: [['win', 'Pick the winner by', ['Most replies', 'Most opens', 'Most meetings']]],
    note: 'Half the leads go each way. After 100 leads the better version gets everyone.',
  },
  aic: {
    g: 3,
    name: 'Read reply with AI',
    icon: IC.sort,
    c: 1,
    f: [['msg', 'What should AI look for?', 'area']],
    note: 'Saves the answer on the lead, so a check after this can use it.',
  },
  save: {
    g: 4,
    name: 'Change lead status',
    icon: IC.tag,
    f: [['to', 'New status', ['Contacted', 'Replied', 'Meeting', 'Customer', 'Not interested']]],
  },
  task: { g: 4, name: 'Create a task for me', icon: IC.tasks, f: [['msg', 'Task', 'text']] },
  deal: { g: 4, name: 'Open a deal', icon: IC.deals, f: [['to', 'Stage', ['Interested', 'Meeting', 'Proposal']]] },
  book: {
    g: 4,
    name: 'Book a meeting',
    icon: IC.cal,
    app: 'ca',
    f: [['len', 'Length', ['15 minutes', '30 minutes', '1 hour']]],
    note: 'Offers free times from your calendar.',
  },
  sheet: { g: 4, name: 'Add to Google Sheet', icon: IC.sheet, app: 'gs', f: [['msg', 'Sheet name', 'text']] },
  hook: {
    g: 4,
    name: 'Send to webhook',
    icon: IC.hook,
    f: [['msg', 'Address', 'text']],
    note: 'Sends the lead as JSON to your own system.',
  },
  notify: { g: 4, name: 'Notify me', icon: IC.bell, f: [['to', 'Where', ['In the app', 'Email', 'WhatsApp']]] },
};
export const GROUPS = ['Start when', 'Find and check', 'Message', 'Decide', 'Update'];
export const TONE = [
  ['#DFF5E8', '#08683E'],
  ['#E8E6FF', '#4A3CC4'],
  ['#E3ECFF', '#1F49D6'],
  ['#FFEFD2', '#855000'],
  ['#E7EAF0', '#364054'],
];
export const DEF: Record<string, Values> = {
  email: {
    sub: 'A quick idea for {business}',
    msg: 'Hello {first name},\n\n{one thing we noticed about the business}\n\nWe help businesses like yours fix that. Would it be useful to see an example?\n\n{your name}',
  },
  email2: {
    sub: 'Example for {business}',
    msg: 'Hello {first name},\n\nHere is the example I mentioned: {example link}\n\nShould I make one for {business}?',
  },
  wa: {
    msg: 'Hi {first name}, thanks for getting back to us. Here is the example: {example link}. When is a good time to talk?',
  },
  tt: { msg: 'Thanks for your message! Is this for a business you run? Tell me its name and I will show you an example.' },
  ig: { msg: 'Thanks for writing! What does your business need most right now?' },
  call: { msg: 'Introduce yourself and say why you are calling.\nAsk how they get customers today.\nOffer a 20-minute meeting.' },
  aiw: { msg: 'Write two friendly sentences that link what they do to what we sell.' },
  aic: { msg: 'Is this person interested, asking a question, or saying no?' },
  research: { msg: 'What do they sell, and what is missing from their website?' },
  find: { msg: 'Restaurants in Lagos with no website', n: '25' },
  enrich: { want: 'Email' },
  score: { min: '70' },
  save: { to: 'Contacted' },
  notify: { to: 'In the app' },
  wait: { for: '3 days' },
  cond: { q: 'They replied' },
  ab: { win: 'Most replies' },
  gate: { to: 'Tasks' },
  task: { msg: 'Call {first name}' },
  deal: { to: 'Interested' },
  book: { len: '30 minutes' },
  tList: { list: 'Any list' },
  tSig: { sig: 'Any signal' },
  tForm: { msg: 'Contact form' },
  tReply: { on: 'Any channel' },
  tTik: { has: '' },
  tIg: { has: '' },
  tTime: { every: 'Every Monday at 08:00' },
  sheet: { msg: 'Leads' },
  hook: { msg: '' },
};
const newId = () => 'n' + Math.random().toString(36).slice(2, 10);
export const mk = (k: string, x: number, y: number, v?: Values | null): Node => ({
  id: newId(),
  k,
  x,
  y,
  v: { ...(DEF[k] || {}), ...(v || {}) },
});
export const portsOf = (k: string): (string | number)[] => (k === 'cond' ? ['y', 'n'] : k === 'ab' ? ['a', 'b'] : [0]);
export function tidy(g: Graph): Graph {
  const kids = (id) =>
      g.edges
        .filter((e) => e.a === id)
        .sort((a, b) => 'ya0nb'.indexOf(String(a.p)) - 'ya0nb'.indexOf(String(b.p)))
        .map((e) => e.b),
    pos: Record<string, { x: number; y: number }> = {};
  let leaf = 0;
  const walk = (id: string, d: number): number => {
    if (pos[id]) return pos[id].x;
    pos[id] = { x: 0, y: 24 + d * 108 };
    const cs = kids(id).filter((c) => !pos[c]);
    pos[id].x = cs.length ? cs.map((c) => walk(c, d + 1)).reduce((a, b) => a + b, 0) / cs.length : leaf++ * 252 + 24;
    return pos[id].x;
  };
  const roots = g.nodes.filter((n) => !g.edges.some((e) => e.b === n.id));
  roots.forEach((n) => walk(n.id, 0));
  g.nodes.forEach((n) => walk(n.id, 0));
  const shift = leaf === 1 ? 150 : 0;
  return { nodes: g.nodes.map((n) => ({ ...n, x: Math.round(pos[n.id].x + shift), y: pos[n.id].y })), edges: g.edges };
}
type Step = [string, (Values | null)?];
export function graph(main: Step[], yes?: Step[] | null, no?: Step[] | null): Graph {
  const nodes: Node[] = [],
    edges: Edge[] = [];
  const run = (list: Step[], from: string | null, port: string | number) => {
    list.forEach(([k, v], i) => {
      const n = mk(k, 0, 0, v);
      nodes.push(n);
      if (from) edges.push({ a: from, p: i ? 0 : port, b: n.id });
      from = n.id;
    });
    return from;
  };
  const last = run(main, null, 0),
    ps = portsOf(main[main.length - 1][0]);
  if (yes) run(yes, last, ps[0]);
  if (no) run(no, last, ps[1] || 0);
  return tidy({ nodes, edges });
}
export const WORDS: [RegExp, string][] = [
  [/whatsapp/, 'wa'],
  [/instagram/, 'ig'],
  [/tiktok/, 'tt'],
  [/e-?mail/, 'email'],
  [/\bcall\b|phone them|\bring\b/, 'call'],
  [/sheet/, 'sheet'],
  [/webhook/, 'hook'],
  [/research|look (them|it) up/, 'research'],
  [/score/, 'score'],
  [/fill in|enrich|missing details/, 'enrich'],
  [/find .*(leads|businesses|people|restaurants|hotels|companies)/, 'find'],
  [/approv/, 'gate'],
  [/two versions|a\/b|split test/, 'ab'],
  [/\btask\b/, 'task'],
  [/\bdeal\b/, 'deal'],
  [/book|meeting/, 'book'],
  [/write|personali[sz]e/, 'aiw'],
  [/mark|status/, 'save'],
  [/\bwait\b|delay|pause/, 'wait'],
  [/notify|alert|tell me/, 'notify'],
  [/check|condition/, 'cond'],
];
export const howLong = (c: string): string | null => {
  const w = c.match(/(\d+|a|an|one|two|three|five) (hour|day|week)/);
  if (!w) return null;
  const n = ({ a: 1, an: 1, one: 1, two: 2, three: 3, five: 5 } as Record<string, number>)[w[1]] || +w[1];
  return w[2] === 'hour'
    ? '1 hour'
    : w[2] === 'week'
      ? '1 week'
      : n <= 1
        ? '1 day'
        : n === 2
          ? '2 days'
          : n <= 4
            ? '3 days'
            : n <= 6
              ? '5 days'
              : '1 week';
};
export function parse(text: string): Graph | null {
  const t = text.toLowerCase().replace(/[’‘]/g, "'");
  let trig: Step = ['tList', {}];
  const skip = /^\s*(when|if|every|each)/.test(t);
  if (/^\s*when.*tiktok/.test(t.split(/[.,]/)[0])) trig = ['tTik', {}];
  else if (/^\s*when.*instagram/.test(t.split(/[.,]/)[0])) trig = ['tIg', {}];
  else if (/^\s*when.*(form|signs up)/.test(t.split(/[.,]/)[0])) trig = ['tForm', {}];
  else if (/^\s*when.*(hiring|hires|signal|branch|changes? job|visits?|raises?|review)/.test(t.split(/[.,]/)[0])) {
    const h = t.split(/[.,]/)[0];
    trig = [
      'tSig',
      {
        sig: /hir/.test(h)
          ? 'Hiring'
          : /branch/.test(h)
            ? 'New branch'
            : /job/.test(h)
              ? 'Changed job'
              : /visit/.test(h)
                ? 'Visited our site'
                : /rais/.test(h)
                  ? 'Raised money'
                  : /review/.test(h)
                    ? 'Bad review'
                    : 'Any signal',
      },
    ];
  } else if (/every|weekly|daily|each (day|week|month)/.test(t))
    trig = [
      'tTime',
      {
        every: /every day|daily|each day/.test(t)
          ? 'Every day at 08:00'
          : /month/.test(t)
            ? 'First day of the month'
            : 'Every Monday at 08:00',
      },
    ];
  else if (/^\s*(when|if) (someone|a lead|anyone|a customer) repl/.test(t)) trig = ['tReply', {}];
  const main: Step[] = [trig],
    yes: Step[] = [],
    no: Step[] = [];
  let cur = main,
    mails = 0,
    q = 'They replied';
  t.split(/[.,;\n]| and then | then | and /).forEach((c, i) => {
    if (i === 0 && skip) return;
    let branch = false;
    if (/otherwise|if not|no reply|(n't|not) (repl|answer|respond)/.test(c)) {
      cur = no;
      branch = true;
    } else if (/\bif\b/.test(c)) {
      cur = yes;
      branch = true;
      q = /open/.test(c)
        ? 'They opened the email'
        : /click/.test(c)
          ? 'They clicked a link'
          : /website/.test(c)
            ? 'They have no website'
            : /interested/.test(c)
              ? 'AI thinks they are interested'
              : /phone|number/.test(c)
                ? 'They have a phone number'
                : /score|fit/.test(c)
                  ? 'Fit score is above 70'
                  : 'They replied';
    }
    const cc = branch
        ? c.replace(/.*\b(open|click|website|interested|number|score|fit|reply|replies|answer|respond|not)\w*/, '')
        : c,
      hits: [number, string, Values | null | undefined][] = [];
    const me = /(notify|alert|tell|email|message|remind) me/.test(cc);
    if (me) hits.push([0, 'notify', { to: /email/.test(cc) ? 'Email' : /whatsapp/.test(cc) ? 'WhatsApp' : 'In the app' }]);
    WORDS.forEach(([re, k]) => {
      const m = cc.match(re);
      if (!m || k === 'cond' || k === 'notify' || (k === 'wait' && /approv/.test(cc)) || (me && (k === 'email' || k === 'wa')))
        return;
      if (k === 'save' && /task|deal/.test(cc)) return;
      let v: Values | null = null;
      if (k === 'wait') v = howLong(cc) ? { for: howLong(cc) } : null;
      if (k === 'save')
        v = { to: /not interested|closed|lost/.test(cc) ? 'Not interested' : /meeting/.test(cc) ? 'Meeting' : 'Contacted' };
      if (k === 'book' && /mark|status/.test(cc)) return;
      if (k === 'find') v = { msg: text.split(/[.,;]/)[i] ? text.split(/[.,;]/)[i].trim() : DEF.find.msg };
      if (k === 'aiw' && hits.some((h) => h[1] === 'wa')) return;
      hits.push([m.index!, k, v]);
    });
    if (/after|later/.test(cc) && howLong(cc) && !hits.some((h) => h[1] === 'wait'))
      hits.push([-1, 'wait', { for: howLong(cc) }]);
    hits
      .sort((a, b) => a[0] - b[0])
      .forEach(([, k, v]) => {
        if (k === 'email') {
          mails++;
          v = mails > 1 ? DEF.email2 : v;
        }
        cur.push([k, v]);
      });
  });
  if (main.length === 1 && !yes.length && !no.length) return null;
  if (yes.length || no.length) main.push(['cond', { q }]);
  return graph(main, yes.length ? yes : null, no.length ? no : null);
}
export const PLAYS: Play[] = [
  {
    name: 'Cold email that moves to WhatsApp',
    cat: 'Get replies',
    text: "When a lead joins my list, research them, write a personal line, send an email and wait 3 days. If they reply, message them on WhatsApp and open a deal. If they don't reply, send a second email, then mark them as contacted.",
  },
  {
    name: 'New leads every Monday',
    cat: 'Find leads',
    text: 'Every Monday, find restaurants in Lagos with no website, fill in missing details, score them, then wait for my approval, then email them.',
  },
  {
    name: 'Answer TikTok messages',
    cat: 'Social',
    text: 'When someone messages me on TikTok, reply on TikTok and add them to a sheet. If they are interested, book a meeting and notify me. If not, mark them as not interested.',
  },
  {
    name: 'Answer Instagram messages',
    cat: 'Social',
    text: 'When someone messages me on Instagram, reply on Instagram. If they have a phone number, call them. If not, create a task.',
  },
  {
    name: 'Act when a company is hiring',
    cat: 'Signals',
    text: 'When a company is hiring, research them, write a personal line and send an email. Wait 2 days. If they reply, book a meeting. If not, create a task.',
  },
  {
    name: 'Reach visitors to your site',
    cat: 'Signals',
    text: 'When a company visits our site, fill in missing details, score them and send an email. If they click, call them. If not, wait 5 days, then send a second email.',
  },
  {
    name: 'Call back form leads',
    cat: 'Get replies',
    text: "When a form is filled in, message them on WhatsApp and wait 1 hour. If they reply, book a meeting. If they don't reply, call them.",
  },
  {
    name: 'Sort every reply',
    cat: 'Save time',
    text: 'When a lead replies, score them. If they are interested, open a deal and notify me. If not, mark them as not interested.',
  },
];

const plural = (n: number, w: string) => n.toLocaleString('en') + ' ' + w + (n === 1 ? '' : 's');

/** The most a single lead can cost: the priciest path through the graph. */
export function costs(a: Graph): number {
  const w = (id: string, seen: string[]): number => {
    const n = a.nodes.find((x) => x.id === id);
    if (!n || seen.includes(id)) return 0;
    return (K[n.k].c || 0) + Math.max(0, ...a.edges.filter((e) => e.a === id).map((e) => w(e.b, [...seen, id])));
  };
  return Math.max(0, ...a.nodes.filter((n) => !a.edges.some((e) => e.b === n.id)).map((n) => w(n.id, [])));
}

export interface Issue {
  text: string;
  id: string | null;
  app?: string;
}
/** What stops an automation from running. The UI shows these and the server refuses to switch on until they are gone. */
export function issuesOf(a: Graph, conn: Record<string, unknown>, appName: (id: string) => string, calls = true): Issue[] {
  const out: Issue[] = [];
  if (!a.nodes.some((n) => K[n.k].g === 0)) out.push({ text: 'Add a starting block', id: null });
  a.nodes.forEach((n) => {
    const k = K[n.k];
    if (n.k === 'call' && !calls) out.push({ text: 'Move to the Growth plan for AI phone calls', id: n.id });
    else if (k.app && !conn[k.app]) out.push({ text: 'Connect ' + appName(k.app), app: k.app, id: n.id });
    if (k.g !== 0 && !a.edges.some((e) => e.b === n.id)) out.push({ text: k.name + ' is not connected', id: n.id });
    if (k.f.some((f) => f[0] === 'msg') && !(n.v.msg || '').trim()) out.push({ text: k.name + ' is empty', id: n.id });
  });
  return out.filter((x, i) => out.findIndex((y) => y.text === x.text) === i);
}

export function subLine(n: Node): string {
  const v = n.v;
  if (n.k === 'email') return v.sub;
  if (n.k === 'find') return v.n + ' leads: ' + v.msg;
  if (n.k === 'cond') return v.q;
  if (n.k === 'wait') return v.for;
  if (n.k === 'tTik' || n.k === 'tIg') return v.has ? 'Mentions ' + v.has : 'Any message';
  if (v.msg !== undefined) return v.msg.split('\n')[0] || 'Not written yet';
  if (v.min) return v.min === 'Any score' ? v.min : 'Above ' + v.min;
  return v.list || v.sig || v.on || v.every || v.want || v.win || v.len || v.to || '';
}

export function insertAfter(
  a: Graph,
  k: string,
  after: Node,
  v?: Values | null,
  p: string | number = portsOf(after.k)[0],
): { graph: Graph; node: Node } {
  const n = mk(k, 0, 0, v),
    out = a.edges.filter((e) => e.a === after.id && e.p === p),
    rest = a.edges.filter((e) => !out.includes(e));
  return {
    node: n,
    graph: tidy({
      nodes: [...a.nodes, n],
      edges: [...rest, { a: after.id, p, b: n.id }, ...out.map((e) => ({ a: n.id, p: portsOf(k)[0], b: e.b }))],
    }),
  };
}

/** Removes blocks and joins whatever was on either side of them. */
export function removeNodes(a: Graph, ids: string[]): Graph {
  let { nodes, edges } = a;
  ids.forEach((id) => {
    const i = edges.find((e) => e.b === id),
      o = edges.find((e) => e.a === id);
    edges = edges.filter((e) => e.a !== id && e.b !== id);
    if (i && o) edges = [...edges, { a: i.a, p: i.p, b: o.b }];
    nodes = nodes.filter((n) => n.id !== id);
  });
  return tidy({ nodes, edges });
}

export const nameFrom = (text: string) =>
  PLAYS.find((p) => p.text === text)?.name ?? text.trim().split(/\s+/).slice(0, 6).join(' ').replace(/[,.]$/, '');

export interface Command {
  reply: string;
  graph?: Graph;
  nid?: string | null;
  built?: boolean;
  missed?: boolean;
}
/** Applies a plain-language instruction to an automation. `missed` means the words were not understood. */
export function command(a: Graph, text: string, selected: string | null): Command {
  const t = text.toLowerCase().replace(/[’‘]/g, "'"),
    cost = costs(a),
    inFlow = (k: string) => a.nodes.filter((n) => n.k === k);
  const find = (s: string) =>
    WORDS.filter(([re]) => re.test(s))
      .map(([re, k]) => [s.search(re), k] as [number, string])
      .sort((x, y) => x[0] - y[0])[0]?.[1];
  const setV = (id: string, v: Values): Graph => ({
    edges: a.edges,
    nodes: a.nodes.map((n) => (n.id === id ? { ...n, v: { ...n.v, ...v } } : n)),
  });
  if (a.nodes.length) {
    if (/how much|cost|credits/.test(t) && !/cheap|reduce|lower|less|fewer/.test(t)) {
      const big = a.nodes.filter((n) => K[n.k].c).sort((x, y) => K[y.k].c! - K[x.k].c!)[0];
      return {
        reply:
          'Up to ' +
          plural(cost, 'credit') +
          ' for each lead.' +
          (big ? ' The most expensive block is “' + K[big.k].name + '” at ' + plural(K[big.k].c!, 'credit') + '.' : ''),
      };
    }
    if (/cheap|reduce|lower|fewer credits/.test(t)) {
      const cut = a.nodes.filter((n) => ['research', 'call'].includes(n.k));
      if (!cut.length)
        return { reply: 'It already uses only the blocks it needs, at up to ' + plural(cost, 'credit') + ' for each lead.' };
      const graph = removeNodes(
        a,
        cut.map((n) => n.id),
      );
      return {
        graph,
        nid: null,
        reply:
          'I removed ' +
          cut.map((n) => '“' + K[n.k].name + '”').join(' and ') +
          '. That saves up to ' +
          plural(cost - costs(graph), 'credit') +
          ' for each lead.',
      };
    }
    if (/what does|explain|summar/.test(t))
      return {
        reply:
          'It starts with “' +
          K[a.nodes[0].k].name +
          '”, then runs ' +
          plural(a.nodes.length - 1, 'block') +
          '. It costs up to ' +
          plural(cost, 'credit') +
          ' for each lead, and it stops when someone replies or opts out.',
      };
    if (/short(er|en)/.test(t)) {
      const e = inFlow('email')[0];
      if (!e) return { reply: 'There is no email in this automation yet.' };
      return {
        nid: e.id,
        graph: setV(e.id, {
          msg: 'Hi {first name},\n\n{one thing we noticed about the business}\n\nWant to see how we would fix it?\n\n{your name}',
        }),
        reply: 'I shortened the first email to three lines.',
      };
    }
    if (/wait/.test(t) && /change|make|set|instead/.test(t) && howLong(t)) {
      const w = inFlow('wait')[0];
      if (w) return { nid: w.id, graph: setV(w.id, { for: howLong(t) }), reply: 'The first wait is now ' + howLong(t) + '.' };
    }
    if (/remove|delete|take out|get rid/.test(t)) {
      const k = find(t.replace(/.*(remove|delete|take out|get rid of)/, '')),
        hit = k ? inFlow(k) : [];
      if (!hit.length)
        return {
          missed: true,
          reply:
            'I could not find that block. Name one that is on the canvas, such as “remove the ' +
            K[a.nodes[a.nodes.length - 1].k].name.toLowerCase() +
            '”.',
        };
      return {
        nid: null,
        graph: removeNodes(a, [hit[hit.length - 1].id]),
        reply: 'I removed “' + K[k!].name + '” and joined the blocks around it.',
      };
    }
    if (/^\s*(add|insert|put|include|also)/.test(t)) {
      const m = t.split(/\b(after|before)\b/),
        k = find(m[0]),
        tk = m[2] ? find(m[2]) : null;
      if (!k) return { missed: true, reply: 'Which block should I add? For example, “add a WhatsApp message after the wait”.' };
      let at: Node | undefined = tk
        ? inFlow(tk)[0]
        : a.nodes.find((n) => n.id === selected) || a.nodes.find((n) => !a.edges.some((e) => e.a === n.id));
      const br = inFlow('cond')[0];
      let side = '';
      if (!tk && br && /repl|answer|respond/.test(t) && /\bif\b/.test(t)) {
        const p = /(not|n't|no) (repl|answer|respond)/.test(t) ? 'n' : 'y';
        side = p === 'n' ? ' if they do not reply' : ' if they reply';
        let e = a.edges.find((x) => x.a === br.id && x.p === p);
        if (!e) {
          const nn = mk(k, 0, 0, null);
          return {
            nid: nn.id,
            graph: tidy({ nodes: [...a.nodes, nn], edges: [...a.edges, { a: br.id, p, b: nn.id }] }),
            reply: 'I added “' + K[k].name + '”' + side + '.',
          };
        }
        while (e) {
          const id: string = e.b;
          at = a.nodes.find((n) => n.id === id);
          e = a.edges.find((x) => x.a === id);
        }
      }
      if (!at) return { missed: true, reply: 'I could not find “' + K[tk || k].name + '” on the canvas.' };
      if (m[1] === 'before') {
        const e = a.edges.find((x) => x.b === at!.id);
        at = (e && a.nodes.find((n) => n.id === e.a)) || at;
      }
      const r = insertAfter(a, k, at, k === 'wait' && howLong(t) ? { for: howLong(t) } : null);
      return {
        nid: r.node.id,
        graph: r.graph,
        reply:
          'I added “' +
          K[k].name +
          '” after “' +
          K[at.k].name +
          '”' +
          side +
          '. ' +
          (K[k].c ? 'It adds up to ' + plural(K[k].c!, 'credit') + ' for each lead.' : 'It uses no credits.'),
      };
    }
  }
  const g = parse(text);
  if (!g)
    return {
      missed: true,
      reply: 'I did not catch that. Say what should happen, like “when a lead joins my list, send an email, wait 3 days”.',
    };
  return {
    graph: g,
    nid: g.nodes[1]?.id ?? null,
    built: true,
    reply:
      'I built ' +
      plural(g.nodes.length, 'block') +
      '. It costs up to ' +
      plural(costs(g), 'credit') +
      ' for each lead. Check the messages, then test it with one lead.',
  };
}
/** Suggestions for the Checks tab: why, the button text, and the instruction that carries it out. */
export function tipsOf(a: Graph): [string, string, string][] {
  const has = (k: string) => a.nodes.some((n) => n.k === k),
    t: [string, string, string][] = [];
  if (!a.nodes.length) return t;
  if (has('email') && !has('aiw') && !has('research'))
    t.push(['Personal first lines get read more', 'Add AI writing', 'add write with ai before the email']);
  if (has('email') && !has('cond') && !has('gate'))
    t.push(['Nothing happens after a reply', 'Add a reply check', 'add a yes or no check after the email']);
  if (has('call') && !has('score'))
    t.push(['Calls are the most expensive block', 'Score leads first', 'add score before the call']);
  if (a.nodes.filter((n) => n.k === 'email').length === 1 && has('wait') && !has('ab'))
    t.push(['You send only one version', 'Test two versions', 'add two versions before the email']);
  if (has('research') && !has('score'))
    t.push(['Every lead is researched, even weak ones', 'Score leads first', 'add score before the research']);
  return t.slice(0, 3);
}
