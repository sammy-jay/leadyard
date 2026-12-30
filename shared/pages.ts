// Every address people can open in a browser. The server uses it for titles and for real 404 answers.
export const PAGES: Record<string, [title: string, about: string]> = {
  '/': [
    'Leadyard, find customers and win them',
    'Leadyard looks up people and businesses who need what you sell, sends the messages, and hands you the ones who answer.',
  ],
  '/how-it-works': ['How Leadyard works', 'Follow one lead from a search to a signed deal, step by step.'],
  '/pricing': [
    'Leadyard pricing',
    'Searching, scoring, saving and sending email cost nothing. Credits are for the things that help you reach a person.',
  ],
  '/contact': [
    'Contact Leadyard',
    'Questions about your account, a bigger plan, or something that broke. A person reads every message.',
  ],
  '/remove-me': [
    'Remove my details from Leadyard',
    'If one of our customers found you here and you would rather not be, we will delete your details and block them from coming back.',
  ],
  '/privacy': ['Leadyard privacy', 'What we collect, why, and how to make us stop.'],
  '/terms': ['Leadyard terms', 'The deal between you and us, in words you can read.'],
};
const TITLES: Record<string, string> = {
  login: 'Log in to Leadyard',
  reset: 'Reset your password',
  verify: 'Check your email',
  signup: 'Create your account',
  invite: 'Join your team',
  setup: 'Set up Leadyard',
  home: 'Home',
  find: 'Search',
  signals: 'Ready to buy',
  enrich: 'Import a list',
  leads: 'My leads',
  automations: 'Automations',
  inbox: 'Inbox',
  tasks: 'To do',
  deals: 'Deals',
  reports: 'Reports',
  credits: 'Billing',
  settings: 'Settings',
};
/** App screens. The ones marked true may have one more part, like /settings/team. */
const APP: Record<string, boolean> = {
  ...{ signup: false, login: false, verify: false, reset: true, invite: true, setup: false },
  ...{ home: false, find: false, signals: false, enrich: false, leads: false, automations: true, inbox: false, tasks: false },
  ...{ deals: false, reports: false, credits: false, settings: true },
};
/** The pages of the platform's owner, under /admin. */
export const ADMIN: Record<string, string> = {
  '': 'Overview',
  customers: 'Customers',
  users: 'Users',
  payments: 'Payments',
  credits: 'Credits',
  keys: 'API keys',
  messages: 'Messages',
  system: 'System',
  log: 'Admin log',
};
export const clean = (p: string) => p.split(/[?#]/)[0].replace(/(.)\/+$/, '$1') || '/';
export function placeOf(path: string): 'site' | 'app' | 'none' {
  const p = clean(path),
    [a, b, c] = p.split('/').slice(1);
  if (Object.hasOwn(PAGES, p)) return 'site';
  return Object.hasOwn(APP, a) && c === undefined && (b === undefined || APP[a]) ? 'app' : 'none';
}
export function titleOf(path: string): [title: string, about: string] {
  const p = clean(path),
    at = placeOf(p);
  return at === 'site' ? PAGES[p] : at === 'app' ? [TITLES[p.split('/')[1]] || 'Leadyard', ''] : ['Page not found', ''];
}
