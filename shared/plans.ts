// What each plan includes. The Pricing page, the app and the server all read this table.
export interface Plan {
  name: string;
  /** Credits each month. On Free they are given once. */
  credits: number;
  people: number;
  /** Automations that can be on at the same time. */
  autos: number;
  calls: boolean;
  api: boolean;
}
export const PLANS = {
  free: { name: 'Free', credits: 200, people: 1, autos: 2, calls: false, api: false },
  starter: { name: 'Starter', credits: 500, people: 1, autos: 5, calls: false, api: false },
  growth: { name: 'Growth', credits: 2000, people: 5, autos: Infinity, calls: true, api: false },
  agency: { name: 'Agency', credits: 10000, people: Infinity, autos: Infinity, calls: true, api: true },
} satisfies Record<string, Plan>;
export type PlanId = keyof typeof PLANS;
export const PLAN_IDS = Object.keys(PLANS) as PlanId[];
/** What customers can pay with. Naira goes through Paystack and dollars through Stripe: see server/payments.ts. */
export const CURRENCIES = ['NGN', 'USD'] as const;
export type Cur = (typeof CURRENCIES)[number];
export const CUR_NAME: Record<Cur, string> = { NGN: 'naira', USD: 'US dollars' };
/** Credits that can be bought on top of a plan. */
export const PACKS = [500, 2000, 10000];
/** Prices in whole units: plans each month, packs once. PLAN_PRICES and PACK_PRICES in .env go before these. */
export const PRICES: Record<Cur, Record<string, number>> = {
  NGN: { starter: 25000, growth: 75000, agency: 250000, 500: 30000, 2000: 90000, 10000: 290000 },
  USD: { starter: 29, growth: 79, agency: 249, 500: 35, 2000: 99, 10000: 299 },
};
export const planCredits = (p: PlanId) =>
  PLANS[p].credits.toLocaleString('en') + (p === 'free' ? ' credits once' : ' credits a month');
export function money(n: number, currency: string) {
  try {
    return new Intl.NumberFormat('en', {
      style: 'currency',
      currency,
      maximumFractionDigits: Number.isInteger(n) ? 0 : 2,
      currencyDisplay: 'narrowSymbol',
    }).format(n);
  } catch {
    return currency + ' ' + n.toLocaleString('en');
  }
}
