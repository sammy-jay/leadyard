import type { App } from '../App';
import { ago, date } from '../format';
import { ctx, links } from './ctx';
import { num } from '../../shared/leads.ts';
import { CUR_NAME, PLANS, PLAN_IDS, money } from '../../shared/plans.ts';
import type { Cur, PlanId } from '../../shared/plans.ts';
import type { Row } from '../../shared/leads.ts';

const KIND: Record<string, string> = {
  email: 'Email addresses',
  phone: 'Phone numbers',
  research: 'AI research',
  enrich: 'Filled-in details',
  wa: 'WhatsApp messages',
  call: 'AI phone calls',
  ai: 'AI writing',
  find: 'New leads found',
};
const many = (n: number, one: string, more: string) =>
  n === Infinity ? 'Unlimited ' + more : num(n) + ' ' + (n === 1 ? one : more);
export function credits(app: App) {
  const { s } = ctx(app),
    cur = s.payIn as Cur,
    prices: Record<string, number> = s.server.prices?.[cur] || {},
    /** Whether this currency can be paid with on this server. */
    open = !!s.server.pay?.[cur],
    owner = s.user.role === 'Owner',
    now = PLANS[s.plan.id as PlanId],
    by: Row[] = s.usedBy,
    mx = by[0]?.n || 1;
  const buy = async (n: number) => {
      const r = await app.send('POST', '/credits/buy', { n, cur });
      if (r?.url) location.href = r.url;
      else if (r) app.say(num(n) + ' test credits added. Nothing was charged.');
    },
    choose = (id: PlanId) => {
      const p = PLANS[id],
        go = () => app.choosePlan(id);
      if (p.credits > now.credits || s.plan.next === id) return void go().then((m) => m && app.say(m));
      app.dialog({
        title: id === 'free' ? 'Cancel your plan?' : 'Move to ' + p.name + '?',
        text: `You keep ${now.name} until ${s.plan.on}. After that you are on ${p.name}. Your leads and credits stay.`,
        yes: id === 'free' ? 'Cancel plan' : 'Move to ' + p.name,
        no: 'Keep ' + now.name,
        go,
      });
    };
  return {
    ...links(app),
    cur,
    setCur: app.setCur,
    /** Why nothing can be bought in this currency. */
    closed: open ? '' : `Paying in ${CUR_NAME[cur]} is not open yet.`,
    planNow: now.name,
    planWhen: s.plan.next
      ? `${s.plan.next === 'free' ? 'Ends' : 'Changes to ' + PLANS[s.plan.next as PlanId].name} on ${s.plan.on}`
      : s.plan.on
        ? 'Renews on ' + s.plan.on
        : 'No monthly payment',
    plans: PLAN_IDS.map((id) => {
      const p = PLANS[id],
        mine = id === s.plan.id;
      return {
        id,
        name: p.name,
        price: id === 'free' ? money(0, cur) : money(prices[id] || 0, cur),
        per: id === 'free' ? '' : 'a month',
        points: [
          num(p.credits) + (id === 'free' ? ' credits, once' : ' credits a month'),
          many(p.people, 'person', 'people'),
          many(p.autos, 'automation', 'automations'),
          ...(p.calls ? ['AI phone calls'] : []),
          ...(p.api ? ['API and webhooks'] : []),
        ],
        mine,
        btn: mine
          ? s.plan.next
            ? 'Keep ' + p.name
            : 'Current plan'
          : s.plan.next === id
            ? 'Starts on ' + s.plan.on
            : p.credits > now.credits
              ? 'Choose ' + p.name
              : id === 'free'
                ? 'Cancel plan'
                : 'Move to ' + p.name,
        off: !owner || (mine ? !s.plan.next : s.plan.next === id || (p.credits > now.credits && !open)),
        go: () => choose(id),
      };
    }),
    notOwner: !owner,
    cUsed: num(by.reduce((n, l) => n + l.n, 0)),
    cBy: by.map((x) => ({ k: KIND[x.kind] || x.kind, n: num(x.n), w: Math.max(2, Math.round((100 * x.n) / mx)) + '%' })),
    cNone: !by.length,
    cLog: (s.log as Row[]).map((l) => ({
      a: ago(l.at, { clock: ago(l.at).startsWith('Today') }),
      b: l.what as string,
      c: l.place as string,
      n: '-' + num(l.n),
    })),
    cBuys: [
      ['Show an email address', '1'],
      ...(s.server.paidPeople ? [['Find a new person, with their email', '1']] : []),
      ['Show a phone number', '8'],
      ['Research a lead with AI', '3'],
      ['Fill in a row', '2'],
      ['AI writes a message', '1'],
      ['Send a WhatsApp message', '1'],
      ['AI phone call', '10'],
      ['Searching businesses, scoring, saving, email', 'Free'],
    ].map(([k, n]) => ({ k, n })),
    noLog: !s.log.length,
    canTopup: !!s.server.canBuy && s.hasCard,
    packs: (s.server.packs as number[]).map((n) => ({
      n: num(n),
      price: money(prices[n] || 0, cur),
      off: !open || s.user.role === 'Viewer',
      buy: () => void buy(n),
    })),
    bills: (s.bills as Row[]).map((b) => ({
      ref: b.ref,
      when: date(b.at),
      what: b.what,
      amount: money(b.amount, b.currency),
      state: b.status === 'refunded' ? 'Refunded' : 'Paid',
    })),
    showBills: owner,
    topup: !!s.topup,
    tT: s.topup ? '#1B1726' : '#8B94A5',
    tJ: s.topup ? 'flex-end' : 'flex-start',
    fT: () => app.save({ topup: !s.topup }),
    cap: s.cap as string,
    setCap2: (e: any) => app.save({ cap: e.target.value }),
  };
}
export type CreditsVM = ReturnType<typeof credits>;
