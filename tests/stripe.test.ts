// Naira goes through Paystack and dollars through Stripe. A pretend Stripe answers here, nothing leaves this computer.
import { client, owner } from './api.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { all, clock, get, run } from '../server/db.ts';
import { env } from '../server/env.ts';
import { hmac } from '../server/crypto.ts';
import { renew } from '../server/billing.ts';
import { sweep } from '../server/payments.ts';

const real = globalThis.fetch,
  ws = (id: string) => get('SELECT * FROM workspaces WHERE id=?', id)!;
const until = async (ok: () => unknown) => {
  for (let i = 0; i < 200; i++) {
    if (await ok()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('Timed out');
};
function stripe() {
  const sessions = new Map<string, any>(),
    intents = new Map<string, any>(),
    calls: { path: string; form: URLSearchParams | null; auth: string; once: string }[] = [],
    paystack: any[] = [];
  let card: 'good' | 'declined' | 'lost' = 'good',
    n = 0;
  globalThis.fetch = (async (u: any, o: any) => {
    const x = new URL(String(u)),
      form = o.body && x.host === 'api.stripe.com' ? new URLSearchParams(String(o.body)) : null;
    if (x.host === 'api.paystack.co') {
      paystack.push(JSON.parse(o.body));
      return Response.json({ status: true, data: { authorization_url: 'https://paystack.example/pay' } });
    }
    assert.equal(x.host, 'api.stripe.com');
    const path = x.pathname.replace('/v1/', ''),
      id = path.split('/')[1] === 'sessions' ? path.split('/')[2] : path.split('/')[1];
    calls.push({ path, form, auth: o.headers.authorization, once: o.headers['idempotency-key'] });
    if (path === 'checkout/sessions') {
      const s = {
        id: 'cs_' + ++n,
        url: 'https://stripe.example/' + n,
        payment_status: 'unpaid',
        status: 'open',
        payment_intent: null,
        form,
      };
      sessions.set(s.id, s);
      return Response.json(s);
    }
    if (path.startsWith('checkout/sessions/')) return Response.json(sessions.get(id));
    if (path === 'payment_intents' && form) {
      const i = {
        id: 'pi_' + ++n,
        status: card === 'declined' ? 'requires_payment_method' : 'succeeded',
        amount_received: card === 'declined' ? 0 : Number(form.get('amount')),
        currency: form.get('currency'),
        customer: form.get('customer'),
        payment_method: form.get('payment_method'),
        metadata: { ref: form.get('metadata[ref]') },
      };
      intents.set(i.id, i);
      if (card === 'declined') return Response.json({ error: { message: 'Your card was declined.' } }, { status: 402 });
      if (card === 'lost') throw new TypeError('fetch failed');
      return Response.json(i);
    }
    if (path === 'payment_intents') return Response.json({ data: [...intents.values()].reverse() });
    return Response.json(intents.get(id));
  }) as typeof fetch;
  env.stripeKey = 'sk_test';
  env.stripeHook = 'whsec';
  return {
    calls,
    paystack,
    card: (x: typeof card) => (card = x),
    last: () => [...sessions.values()].pop(),
    /** The customer pays on Stripe's page. */
    pay(o: object = {}) {
      const s = this.last();
      s.payment_status = 'paid';
      s.status = 'complete';
      s.payment_intent = {
        id: 'pi_' + ++n,
        status: 'succeeded',
        amount_received: Number(s.form.get('line_items[0][price_data][unit_amount]')),
        currency: 'usd',
        customer: 'cus_1',
        payment_method: 'pm_1',
        ...o,
      };
      return s;
    },
    stop() {
      globalThis.fetch = real;
      env.stripeKey = env.stripeHook = env.paystackKey = '';
      env.paystackUsd = false;
    },
  };
}
const hook = (ref: string, o: { at?: number; key?: string; type?: string } = {}) => {
  const b = JSON.stringify({ type: o.type || 'checkout.session.completed', data: { object: { client_reference_id: ref } } }),
    t = o.at || Math.floor(Date.now() / 1000);
  return client().post('/hooks/stripe', b, { 'stripe-signature': `t=${t},v1=${hmac('sha256', o.key || 'whsec', t + '.' + b)}` });
};

test('each currency has its own payment service', async () => {
  const a = await owner('free'),
    s = stripe();
  try {
    env.paystackKey = 'sk_paystack';
    assert.equal((await a.post('/api/app/plan', { plan: 'starter', cur: 'USD' })).json.url, 'https://stripe.example/1');
    const f = s.last().form as URLSearchParams;
    assert.deepEqual(
      ['line_items[0][price_data][unit_amount]', 'line_items[0][price_data][currency]', 'mode', 'customer_email'].map((k) =>
        f.get(k),
      ),
      ['2900', 'usd', 'payment', a.email],
    );
    assert.equal(s.calls[0].auth, 'Bearer sk_test');
    assert.equal(s.paystack.length, 0);
    assert.equal((await a.post('/api/app/plan', { plan: 'starter', cur: 'NGN' })).json.url, 'https://paystack.example/pay');
    assert.deepEqual([s.paystack[0].amount, s.paystack[0].currency], [2500000, 'NGN']);
    assert.equal((await a.post('/api/app/credits/buy', { n: 500, cur: 'USD' })).json.url, 'https://stripe.example/2');
    assert.equal(s.last().form.get('line_items[0][price_data][unit_amount]'), '3500');
    assert.equal((await a.post('/api/app/credits/buy', { n: 500, cur: 'EUR' })).status, 400);
    assert.deepEqual(
      all('SELECT currency,provider,status FROM payments WHERE ws=? ORDER BY rowid', a.ws).map((x) => Object.values(x).join()),
      ['USD,stripe,pending', 'NGN,paystack,pending', 'USD,stripe,pending'],
    );
    const me = (await a.get('/api/app/boot')).json;
    assert.ok(!JSON.stringify(me).includes('sk_test'));
    assert.equal(ws(a.ws).plan, 'free', 'nothing is given out before the money arrives');
  } finally {
    s.stop();
  }
});
test('a currency that nobody takes yet cannot be paid in', async () => {
  const a = await owner('free'),
    s = stripe();
  env.testMode = false;
  try {
    const r = await a.post('/api/app/plan', { plan: 'starter', cur: 'NGN' });
    assert.ok(r.status >= 400);
    assert.match(r.json.error, /naira is not open yet/);
    assert.ok((await a.post('/api/app/credits/buy', { n: 500, cur: 'NGN' })).status >= 400);
    env.stripeKey = '';
    env.paystackKey = 'sk_paystack';
    assert.match((await a.post('/api/app/plan', { plan: 'starter', cur: 'USD' })).json.error, /US dollars is not open yet/);
    // A Nigerian business can let Paystack take dollars.
    env.paystackUsd = true;
    assert.equal((await a.post('/api/app/plan', { plan: 'starter', cur: 'USD' })).json.url, 'https://paystack.example/pay');
    assert.deepEqual([s.paystack[0].amount, s.paystack[0].currency], [2900, 'USD']);
  } finally {
    env.testMode = true;
    s.stop();
  }
});
test('Stripe’s message is only believed with its signature, and only about a payment that Stripe confirms', async () => {
  const a = await owner('free'),
    s = stripe();
  try {
    await a.post('/api/app/credits/buy', { n: 500, cur: 'USD' });
    const ref = s.last().form.get('client_reference_id');
    assert.equal((await hook(ref, { key: 'wrong' })).status, 401);
    assert.equal((await hook(ref, { at: Math.floor(Date.now() / 1000) - 900 })).status, 401, 'an old message sent again');
    assert.equal((await client().post('/hooks/stripe', '{}')).status, 401);
    const still = async () => {
      assert.equal((await hook(ref)).status, 200);
      await new Promise((r) => setTimeout(r, 60));
      assert.equal(ws(a.ws).credits, 200);
    };
    await still();
    s.pay({ amount_received: 100 });
    await still();
    s.pay({ currency: 'ngn' });
    await still();
    s.pay();
    await Promise.all([hook(ref), hook(ref), hook(ref)]);
    await until(() => ws(a.ws).credits === 700);
    const back = await a.get('/pay/done?reference=' + ref);
    assert.equal(back.status, 302);
    assert.match(back.headers.get('location')!, /^\/credits\?say=Payment%20received/);
    assert.equal(ws(a.ws).credits, 700, 'added once');
    assert.ok(!String(ws(a.ws).pay_auth).includes('pm_1'), 'the saved card is sealed');
  } finally {
    s.stop();
  }
});
test('a plan in dollars renews with the saved card, also when an answer gets lost, and ends when the bank says no', async () => {
  const a = await owner('free'),
    s = stripe();
  const charges = () => s.calls.filter((c) => c.path === 'payment_intents' && c.form).length,
    due = () => run('UPDATE workspaces SET plan_until=? WHERE id=?', clock.now() - 1000, a.ws),
    start = clock.offset;
  try {
    await a.post('/api/app/plan', { plan: 'growth', cur: 'USD' });
    s.pay();
    await a.get('/pay/done?reference=' + s.last().form.get('client_reference_id'));
    assert.deepEqual([ws(a.ws).plan, ws(a.ws).credits], ['growth', 2200]);
    due();
    await Promise.all([renew(), renew()]);
    assert.equal(charges(), 1);
    const c = s.calls.find((x) => x.path === 'payment_intents')!;
    assert.deepEqual(
      ['amount', 'currency', 'customer', 'payment_method', 'off_session', 'confirm'].map((k) => c.form!.get(k)),
      ['7900', 'usd', 'cus_1', 'pm_1', 'true', 'true'],
    );
    assert.equal(c.once, c.form!.get('metadata[ref]'), 'Stripe makes the same charge only once');
    assert.equal(ws(a.ws).credits, 4200);

    s.card('lost');
    due();
    await renew();
    assert.equal(charges(), 2);
    clock.offset += 18e4;
    await sweep();
    await renew();
    assert.equal(charges(), 2, 'the money may have arrived, so it is looked up and not taken again');
    assert.deepEqual([ws(a.ws).credits, ws(a.ws).plan_until > clock.now()], [6200, true]);

    s.card('declined');
    due();
    for (let i = 0; i < 5; i++) {
      await renew();
      clock.offset += 864e5;
    }
    assert.equal(charges(), 6, 'the first try and three more');
    assert.deepEqual([ws(a.ws).plan, ws(a.ws).credits], ['free', 6200]);
    assert.equal(all("SELECT 1 FROM payments WHERE ws=? AND status='failed'", a.ws).length, 4);
  } finally {
    clock.offset = start;
    s.stop();
  }
});
test('a payment that nobody told us about is found', async () => {
  const a = await owner('free'),
    s = stripe();
  try {
    await a.post('/api/app/credits/buy', { n: 2000, cur: 'USD' });
    s.pay();
    run('UPDATE payments SET at=at-3e5 WHERE ws=?', a.ws);
    await sweep();
    assert.equal(ws(a.ws).credits, 2200);
    const bill = (await a.get('/api/app/boot')).json.bills[0];
    assert.deepEqual([bill.amount, bill.currency, bill.status], [99, 'USD', 'paid']);
  } finally {
    s.stop();
  }
});
