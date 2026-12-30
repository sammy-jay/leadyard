// What the pages need to know from the server. It only reads settings, so it is safe to use while building.
import type { Metadata } from 'next';
import { CURRENCIES, PACKS, PLAN_IDS, PRICES } from '../shared/plans.ts';
import type { Cur } from '../shared/plans.ts';
import { titleOf } from '../shared/pages.ts';

const e = (k: string) => (process.env[k] || '').trim();
/** Facts about the company that the public pages show. Anything missing is shown there as a [PLACEHOLDER]. */
const FACTS = {
  company: 'COMPANY_NAME',
  address: 'COMPANY_ADDRESS',
  country: 'COMPANY_COUNTRY',
  email: 'SUPPORT_EMAIL',
  phone: 'SUPPORT_WHATSAPP',
  hours: 'SUPPORT_HOURS',
  reply: 'SUPPORT_REPLY_TIME',
  privacy: 'PRIVACY_EMAIL',
  deadline: 'REMOVAL_DEADLINE',
  providers: 'PROVIDERS_URL',
  keepAccount: 'ACCOUNT_DATA_KEPT',
  keepLeads: 'LEAD_DATA_KEPT',
  rollover: 'ROLLOVER_RULE',
  refund: 'REFUND_RULE',
  liability: 'LIABILITY_WORDING',
  legalDate: 'LEGAL_DATE',
};
export type Company = Record<keyof typeof FACTS, string>;
export type PriceList = Record<Cur, Record<string, number>>;
export type Site = Company & { prices: PriceList };
export const company = () => Object.fromEntries(Object.entries(FACTS).map(([k, v]) => [k, e(v)])) as Company;
/** Reads "starter:9000,growth:29000". */
const priceIn = (list: string, id: string | number) =>
  Number(new Map(list.split(',').map((x) => x.split(':').map((y) => y.trim()) as [string, string])).get(String(id)) || 0);
/** The currency of PLAN_PRICES and PACK_PRICES when their name does not say it. */
export const home = (): Cur => CURRENCIES.find((c) => c === e('PACK_CURRENCY').toUpperCase()) || 'NGN';
/** What a plan or a pack costs. .env goes first: PLAN_PRICES_USD, then PLAN_PRICES for the home currency, then shared/plans.ts. */
export function price(cur: Cur, item: string | number): number {
  const k = typeof item === 'number' ? 'PACK_PRICES' : 'PLAN_PRICES';
  return priceIn(e(k + '_' + cur), item) || (cur === home() && priceIn(e(k), item)) || PRICES[cur][item] || 0;
}
export const priceList = () =>
  Object.fromEntries(
    CURRENCIES.map((c) => [c, Object.fromEntries([...PLAN_IDS, ...PACKS].map((x) => [x, price(c, x)]))]),
  ) as PriceList;
export const facts = (): Site => ({ ...company(), prices: priceList() });
/** The address people use, without a slash at the end. */
export function address() {
  const host = e('VERCEL_PROJECT_PRODUCTION_URL') || process.env.ON_VERCEL_HOST || e('VERCEL_URL'),
    online = e('RENDER_EXTERNAL_URL') || (host && 'https://' + host),
    own = e('APP_URL');
  // An address of your own computer, copied along with the other settings, is of no use on the internet.
  return ((online && /\/\/(localhost|127\.)/.test(own) ? '' : own) || online || `http://localhost:${e('PORT') || 3000}`).replace(
    /\/$/,
    '',
  );
}

/** The name in a MongoDB address. Without one the driver says "test", which is nobody's intention. */
export const dbName = (uri: string) => decodeURIComponent(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/.exec(uri)?.[1] || 'leadyard');

/** Title and description of a public page. */
export function about(path: string): Metadata {
  const [title, description] = titleOf(path);
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: 'Leadyard', type: 'website' },
  };
}
/** Title of an app screen. Search engines are kept out by the layout. */
export const screen = (path: string): Metadata => ({ title: titleOf('/' + path)[0] });
