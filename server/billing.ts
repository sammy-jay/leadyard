// Plans: what a workspace pays for each month, and what happens when that changes.
import { all, clock, get, run, tx } from './db.ts';
import { env } from './env.ts';
import { chargeCard, checkout, confirm, priceOf, providerOf, savedCard } from './payments.ts';
import { addCredits, emit, hooks, planId, settings, tzOf } from './workspace.ts';
import { local } from '../shared/time.ts';
import { CUR_NAME, PLANS } from '../shared/plans.ts';
import type { Cur, PlanId } from '../shared/plans.ts';

const DAY = 864e5;
/** The same day next month, or the last day of that month when it is shorter. */
export function monthAfter(t: number) {
  const d = new Date(t),
    day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.getTime();
}
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
export const dayName = (ws: string, t: number) => {
  const l = local(t, tzOf(ws));
  return l.d + ' ' + MONTHS[l.mo - 1];
};
/** Puts a workspace on a paid plan for a month and adds that month's credits. Unused credits stay. */
export function activate(ws: string, plan: PlanId, from = clock.now()) {
  const n = PLANS[plan].credits,
    until = monthAfter(from);
  run(
    'UPDATE workspaces SET plan=?, plan_until=?, plan_next=NULL, plan_tries=0, credits=credits+?, max_credits=credits+? WHERE id=?',
    plan,
    until > clock.now() ? until : monthAfter(clock.now()),
    n,
    n,
    ws,
  );
  const s = settings(ws);
  if (s.lowTold) run("UPDATE workspaces SET settings=json_set(settings,'$.lowTold',json('false')) WHERE id=?", ws);
  trim(ws);
  emit(ws, ['credits', 'team', 'autos']);
}
/** Turns off what the plan no longer covers. The longest-running automations stay on. */
function trim(ws: string) {
  const plan = PLANS[planId(ws)],
    live = all('SELECT id,nodes FROM autos WHERE ws=? AND live=1 ORDER BY created,rowid', ws),
    calls = (a: (typeof live)[number]) => !plan.calls && JSON.parse(a.nodes).some((n: { k: string }) => n.k === 'call'),
    keep = live.filter((a) => !calls(a)).slice(0, plan.autos),
    off = live.filter((a) => !keep.includes(a));
  off.forEach((a) => run('UPDATE autos SET live=0 WHERE id=?', a.id));
  return off.length;
}
/** Ends the plan without telling anyone. Returns how many automations had to stop. */
function drop(ws: string) {
  run("UPDATE workspaces SET plan='free', plan_until=NULL, plan_next=NULL, plan_tries=0 WHERE id=?", ws);
  const off = trim(ws);
  emit(ws, ['credits', 'team', 'autos']);
  return off;
}
/** An admin puts a workspace on a plan for some months. `renew` charges their card afterwards. Otherwise it goes back to Free. */
export function setPlan(ws: string, plan: PlanId, o: { months: number; credits: boolean; renew: boolean }) {
  if (plan === 'free') return void drop(ws);
  const w = get('SELECT plan,plan_until FROM workspaces WHERE id=?', ws)!;
  let until = w.plan === plan && w.plan_until > clock.now() ? w.plan_until : clock.now();
  for (let i = 0; i < o.months; i++) until = monthAfter(until);
  run(
    'UPDATE workspaces SET plan=?, plan_until=?, plan_next=?, plan_tries=0 WHERE id=?',
    plan,
    until,
    o.renew ? null : 'free',
    ws,
  );
  if (o.credits) addCredits(ws, PLANS[plan].credits);
  trim(ws);
  emit(ws, ['credits', 'team', 'autos']);
}
function toFree(ws: string, why: string) {
  const was = PLANS[planId(ws)].name,
    off = drop(ws);
  const title = 'You are on the Free plan now',
    body =
      why +
      ` Your ${was} plan has ended. You keep your leads and the credits you have left.` +
      (off ? ` ${off === 1 ? 'One automation was' : off + ' automations were'} turned off, because Free runs 2 at a time.` : '');
  hooks.alert(ws, -1, title, body);
  hooks.alert(ws, -2, title, body);
}
/** Changes plan. A bigger plan starts when it is paid. A smaller one starts on the next billing date. */
export async function choose(
  ws: string,
  user: { id: string; email: string },
  plan: PlanId,
  cur: Cur,
): Promise<{ url?: string; say?: string }> {
  const w = get('SELECT plan,plan_until,plan_next FROM workspaces WHERE id=?', ws)!,
    now = PLANS[w.plan as PlanId],
    next = PLANS[plan];
  if (plan === w.plan) {
    if (!w.plan_next) return { say: 'You are already on ' + next.name + '.' };
    run('UPDATE workspaces SET plan_next=NULL WHERE id=?', ws);
    emit(ws, ['credits']);
    return { say: 'You stay on ' + next.name + '.' };
  }
  if (next.credits < now.credits) {
    run('UPDATE workspaces SET plan_next=? WHERE id=?', plan, ws);
    emit(ws, ['credits']);
    const on = dayName(ws, w.plan_until);
    return { say: plan === 'free' ? `Your plan ends on ${on}.` : `You move to ${next.name} on ${on}.` };
  }
  const item = { plan, n: next.credits };
  if (providerOf(cur) && priceOf(cur, item)) return { url: await checkout(ws, user.id, user.email, item, cur) };
  if (!env.testMode)
    throw new Error(`Paying in ${CUR_NAME[cur]} is not open yet. Pick the other currency, or write to us from the Contact page.`);
  activate(ws, plan);
  return { say: `You are on ${next.name} now. This is a test, nothing was charged.` };
}
let busy = false;
/** Renews every plan whose month is over. A failed card is tried again each day for three days. */
export async function renew() {
  if (busy) return;
  busy = true;
  try {
    for (const w of all(
      "SELECT * FROM workspaces WHERE plan<>'free' AND paused IS NULL AND plan_until+plan_tries*? <= ?",
      DAY,
      clock.now(),
    ))
      await renewOne(w as { id: string }).catch((e) => console.error('Renewal:', e));
  } finally {
    busy = false;
  }
}
async function renewOne({ id: ws }: { id: string }) {
  // A payment we have not heard back about may have gone through. Never charge again before we know.
  for (const p of all(
    "SELECT ref,at FROM payments WHERE ws=? AND plan IS NOT NULL AND status='pending' AND ref LIKE 'lyplan%'",
    ws,
  ))
    if (await confirm(p.ref).catch(() => false)) return;
    else if (get('SELECT status FROM payments WHERE ref=?', p.ref)!.status === 'pending') {
      if (p.at > clock.now() - 20 * 36e5) return;
      run("UPDATE payments SET status='failed' WHERE ref=?", p.ref);
    }
  const w = get('SELECT * FROM workspaces WHERE id=?', ws)!,
    plan = (w.plan_next || w.plan) as PlanId,
    card = savedCard(ws);
  if (plan === 'free') return toFree(ws, 'The time you had is over.');
  if (env.testMode && !card) return activate(ws, plan, w.plan_until);
  let why = 'There is no saved card.';
  if (card)
    try {
      if (await chargeCard(ws, { plan, n: PLANS[plan].credits }, 'lyplan')) return;
      why = 'Your card was declined.';
    } catch (e) {
      console.error('Renewal:', e);
      why = 'The payment did not go through.';
    }
  if (w.plan_tries >= 3) return toFree(ws, why);
  run('UPDATE workspaces SET plan_tries=plan_tries+1 WHERE id=?', ws);
  if (!w.plan_tries) {
    const title = 'Your ' + PLANS[plan].name + ' plan could not be renewed',
      body = why + ' We try again each day for three days. To use another card, choose your plan again on the Billing page.';
    hooks.alert(ws, -1, title, body);
    hooks.alert(ws, -2, title, body);
  }
}
/** Called by payments.ts once a payment is confirmed for a plan. */
export function paidFor(ws: string, plan: PlanId, renewal: boolean) {
  tx(() => activate(ws, plan, renewal ? get('SELECT plan_until u FROM workspaces WHERE id=?', ws)!.u || undefined : undefined));
}
