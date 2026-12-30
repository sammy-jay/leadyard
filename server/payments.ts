// Taking money for credit packs and plans: naira with Paystack, dollars with Stripe.
// Nothing is given out before Paystack or Stripe itself confirms the payment.
import { all, clock, get, insert, run, tx } from './db.ts';
import { env } from './env.ts';
import { api } from './http.ts';
import { claim, later, unclaim } from './turns.ts';
import { open, seal, token } from './crypto.ts';
import { owner } from './alerts.ts';
import { addCredits, emit, hooks, patchSettings } from './workspace.ts';
import { num, plural } from '../shared/leads.ts';
import { CURRENCIES, CUR_NAME, PLANS } from '../shared/plans.ts';
import type { Cur, PlanId } from '../shared/plans.ts';
import type { Row } from '../shared/leads.ts';

/** A pack of credits, or a month of a plan. */
export interface Item {
  n: number;
  plan?: PlanId;
}
export type Provider = 'paystack' | 'stripe';
export const PROVIDER: Record<Provider, string> = { paystack: 'Paystack', stripe: 'Stripe' };
/** Who takes a currency on this server, or null when nobody does yet. */
export const providerOf = (cur: Cur): Provider | null =>
  cur === 'NGN'
    ? env.paystackKey
      ? 'paystack'
      : null
    : env.stripeKey
      ? 'stripe'
      : env.paystackKey && env.paystackUsd
        ? 'paystack'
        : null;
export const canPay = () => CURRENCIES.some(providerOf);
const works = (p: Provider) => !!(p === 'stripe' ? env.stripeKey : env.paystackKey);
export const priceOf = (cur: Cur, p: Item) => env.price(cur, p.plan || p.n);

/** The saved card of a workspace, opened. Cards saved before Stripe was there are Paystack ones in naira. */
interface Saved {
  by: Provider;
  cur: Cur;
  /** Paystack */
  code?: string;
  email?: string;
  /** Stripe */
  customer?: string;
  method?: string;
}
export function savedCard(ws: string): Saved | null {
  const a = get('SELECT pay_auth FROM workspaces WHERE id=?', ws)?.pay_auth;
  if (!a) return null;
  const c = { by: 'paystack', cur: env.packCurrency, ...(open(a) as object) } as Saved;
  return works(c.by) ? c : null;
}

const paystack = (path: string, body?: unknown) =>
    api('https://api.paystack.co/transaction/' + path, { headers: { authorization: 'Bearer ' + env.paystackKey }, body }),
  stripe = (path: string, form?: Record<string, string>, once?: string) =>
    api('https://api.stripe.com/v1/' + path, {
      headers: { authorization: 'Bearer ' + env.stripeKey, ...(once ? { 'idempotency-key': once } : {}) },
      form,
    });
const order = (ws: string, user: string | null, p: Item, cur: Cur, by: Provider, kind: string) => {
  const ref = kind + token(12).replace(/[^a-zA-Z0-9]/g, ''),
    amount = Math.round(priceOf(cur, p) * 100);
  insert('payments', {
    ref,
    ws,
    user,
    n: p.n,
    amount,
    status: 'pending',
    plan: p.plan || null,
    currency: cur,
    provider: by,
    at: clock.now(),
  });
  return { ref, amount };
};
/** Starts a payment and returns the page where the customer pays. */
export async function checkout(ws: string, user: string, email: string, p: Item, cur: Cur): Promise<string> {
  const by = providerOf(cur);
  if (!by || !priceOf(cur, p)) throw new Error(`Paying in ${CUR_NAME[cur]} is not open yet.`);
  const { ref, amount } = order(ws, user, p, cur, by, 'ly'),
    done = env.url + '/pay/done?reference=' + ref;
  if (by === 'paystack')
    return (await paystack('initialize', { email, amount, currency: cur, reference: ref, callback_url: env.url + '/pay/done' }))
      .data.authorization_url;
  const s = await stripe(
    'checkout/sessions',
    {
      mode: 'payment',
      customer_creation: 'always',
      customer_email: email,
      client_reference_id: ref,
      'metadata[ref]': ref,
      'payment_intent_data[metadata][ref]': ref,
      'payment_intent_data[setup_future_usage]': 'off_session',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': cur.toLowerCase(),
      'line_items[0][price_data][unit_amount]': String(amount),
      'line_items[0][price_data][product_data][name]': p.plan
        ? `Leadyard ${PLANS[p.plan].name}, one month`
        : `Leadyard, ${plural(p.n, 'credit')}`,
      success_url: done,
      cancel_url: env.url + '/credits?say=' + encodeURIComponent('Nothing was charged.'),
    },
    ref,
  );
  run('UPDATE payments SET ext=? WHERE ref=?', s.id, ref);
  return s.url;
}
/** Charges the saved card without anyone present. True when the money arrived. */
export async function chargeCard(ws: string, p: Item, kind: 'lyauto' | 'lyplan'): Promise<boolean> {
  const c = savedCard(ws);
  if (!c) return false;
  const { ref, amount } = order(ws, owner(ws)?.id || null, p, c.cur, c.by, kind);
  if (c.by === 'paystack')
    await paystack('charge_authorization', {
      authorization_code: c.code,
      email: c.email,
      amount,
      currency: c.cur,
      reference: ref,
    });
  else {
    const i = await stripe(
      'payment_intents',
      {
        amount: String(amount),
        currency: c.cur.toLowerCase(),
        customer: c.customer!,
        payment_method: c.method!,
        off_session: 'true',
        confirm: 'true',
        'metadata[ref]': ref,
      },
      ref,
    ).catch((e) => {
      // 402: the bank said no. Anything else may still go through, and is looked up again later.
      if (/answered 402/.test(e.message)) run("UPDATE payments SET status='failed' WHERE ref=?", ref);
      throw e;
    });
    run('UPDATE payments SET ext=? WHERE ref=?', i.id, ref);
  }
  return confirm(ref);
}
interface Seen {
  paid: boolean;
  /** It is over and no money came. */
  lost: boolean;
  amount: number;
  cur: string;
  card: Saved | null;
}
async function askPaystack(p: Row): Promise<Seen> {
  const d = (await paystack('verify/' + encodeURIComponent(p.ref))).data;
  return {
    paid: d.status === 'success',
    lost: ['failed', 'abandoned', 'reversed'].includes(d.status),
    amount: d.amount,
    cur: d.currency,
    card: d.authorization?.reusable
      ? { by: 'paystack', cur: p.currency, code: d.authorization.authorization_code, email: d.customer.email }
      : null,
  };
}
async function askStripe(p: Row): Promise<Seen> {
  const own = /^ly(auto|plan)/.test(p.ref);
  let i: Row | null = null,
    paid = false;
  if (!own) {
    if (!p.ext) return { paid: false, lost: false, amount: 0, cur: '', card: null };
    const s = await stripe('checkout/sessions/' + encodeURIComponent(p.ext) + '?expand[]=payment_intent');
    i = s.payment_intent;
    paid = s.payment_status === 'paid';
    if (!i) return { paid: false, lost: s.status === 'expired', amount: 0, cur: '', card: null };
  } else {
    if (p.ext) i = await stripe('payment_intents/' + encodeURIComponent(p.ext));
    else {
      // The answer to the charge never reached us. Look for it among this customer's latest payments.
      const c = savedCard(p.ws);
      if (c?.customer)
        i = (await stripe('payment_intents?limit=20&customer=' + encodeURIComponent(c.customer))).data.find(
          (x: Row) => x.metadata?.ref === p.ref,
        );
    }
    paid = i?.status === 'succeeded';
  }
  return {
    paid,
    lost: own && !!i && ['requires_payment_method', 'requires_action', 'canceled'].includes(i.status),
    amount: i?.amount_received || 0,
    cur: String(i?.currency || '').toUpperCase(),
    card:
      i?.customer && i?.payment_method ? { by: 'stripe', cur: p.currency, customer: i.customer, method: i.payment_method } : null,
  };
}
/** Asks Paystack or Stripe about a payment and hands over what was bought once, however often this is called. */
export async function confirm(ref: string): Promise<boolean> {
  const p = get('SELECT * FROM payments WHERE ref=?', ref);
  if (!p) return false;
  if (p.status === 'paid') return true;
  if (p.status === 'refunded') return false;
  p.currency ||= env.packCurrency;
  const d = await (p.provider === 'stripe' ? askStripe : askPaystack)(p);
  if (!d.paid || d.amount !== p.amount || d.cur !== p.currency) {
    if (d.lost && /^ly(auto|plan)/.test(ref)) run("UPDATE payments SET status='failed' WHERE ref=?", ref);
    return false;
  }
  if (tx(() => run("UPDATE payments SET status='paid' WHERE ref=? AND status<>'paid'", ref).changes)) {
    if (d.card) run('UPDATE workspaces SET pay_auth=? WHERE id=?', seal(d.card), p.ws);
    if (p.plan) {
      const { paidFor } = await import('./billing.ts');
      paidFor(p.ws, p.plan, ref.startsWith('lyplan'));
      emit(p.ws, ['credits'], 'Your ' + PLANS[p.plan as PlanId].name + ' plan is paid. ' + num(p.n) + ' credits added');
    } else {
      addCredits(p.ws, p.n);
      emit(p.ws, ['credits'], num(p.n) + ' credits added');
    }
  }
  return true;
}
/** Buys the smallest pack again when the balance drops below 100 and the customer switched this on. */
hooks.topup = (ws) => {
  if (
    !savedCard(ws) ||
    get("SELECT 1 FROM payments WHERE ws=? AND status='pending' AND ref LIKE 'lyauto%' AND at>?", ws, clock.now() - 36e5)
  )
    return;
  if (!claim('charge:' + ws)) return;
  later('Automatic top-up', async () => {
    try {
      if (!(await chargeCard(ws, { n: env.packs[0] }, 'lyauto'))) throw new Error('The card was declined');
    } catch (e) {
      patchSettings(ws, (s) => {
        s.topup = false;
      });
      emit(ws, ['settings']);
      hooks.alert(ws, 4, 'Automatic top-up failed', 'It has been switched off. ' + (e as Error).message);
    } finally {
      unclaim('charge:' + ws);
    }
  });
};
/** Catches payments whose confirmation we missed. */
export async function sweep() {
  if (canPay())
    for (const p of all(
      "SELECT ref FROM payments WHERE status='pending' AND at>? AND at<?",
      clock.now() - 864e5,
      clock.now() - 12e4,
    ))
      await confirm(p.ref).catch(() => {});
}
