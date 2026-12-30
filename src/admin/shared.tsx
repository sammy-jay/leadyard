'use client';
// How customers and payments look, wherever they are listed, and the questions asked before something is changed.
import React from 'react';
import { ago, agoIn } from '../format';
import { CustomerLink, Face, Pill, cash, date, useDesk, useSend } from './parts';
import { num, plural } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';
import { CURRENCIES, PLANS, PLAN_IDS } from '../../shared/plans.ts';
import type { PlanId } from '../../shared/plans.ts';

export const seenText = (at: number | null) => (at ? ago(at) : 'Never');
export const PlanPill = ({ x }: { x: Row }) =>
  x.paused ? (
    <Pill tone="red">Paused</Pill>
  ) : x.tries > 0 ? (
    <Pill tone="amber">{x.planName}, not renewed</Pill>
  ) : x.plan === 'free' ? (
    <Pill>{x.verified ? 'Free' : 'Email not confirmed'}</Pill>
  ) : (
    <Pill tone={x.pays ? 'green' : 'purple'}>{x.pays ? x.planName : x.planName + ', a gift'}</Pill>
  );
/** Amounts in each currency, next to each other. */
export const Sums = ({ list }: { list: Row[] }) => <>{list.length ? list.map((x) => cash(x.n, x.currency)).join(' + ') : '0'}</>;
export function CustomerRows({ rows }: { rows: Row[] }) {
  return (
    <table className="t rows bare roomy">
      <thead>
        <tr>
          <th scope="col">Customer</th>
          <th scope="col">Plan</th>
          <th scope="col" className="r">
            Credits left
          </th>
          <th scope="col" className="r">
            Used in 30 days
          </th>
          <th scope="col" className="r">
            Paid
          </th>
          <th scope="col">Last seen</th>
          <th scope="col">Joined</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((x) => (
          <tr key={x.id} className="hv">
            <td className="m1">
              <span className="duo">
                <Face name={x.name} />
                <span>
                  <CustomerLink ws={x.id} name={x.name} />
                  <small>
                    {x.email}
                    {x.people > 1 ? `, ${plural(x.people - 1, 'more person').replace('persons', 'people')}` : ''}
                  </small>
                </span>
              </span>
            </td>
            <td className="m2">
              <PlanPill x={x} />
            </td>
            <td className="r gy" data-l="Credits">
              {num(x.credits)}
            </td>
            <td className="r gy" data-l="Used">
              {num(x.used)}
            </td>
            <td className="r gy" data-l="Paid">
              <Sums list={x.paid} />
            </td>
            <td className="gy" data-l="Last seen:">
              {seenText(x.seen)}
            </td>
            <td className="mx">{date(x.created)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
const STATUS: Record<string, [string, 'grey' | 'green' | 'red' | 'amber' | 'purple']> = {
  paid: ['Paid', 'green'],
  pending: ['Waiting', 'amber'],
  left: ['Not finished', 'grey'],
  failed: ['Failed', 'red'],
  refunded: ['Refunded', 'purple'],
};
export function PaymentRows({ rows, bare, reload }: { rows: Row[]; bare?: boolean; reload: () => void }) {
  const { ask } = useDesk(),
    send = useSend(reload),
    { say } = useDesk();
  const check = async (p: Row) => {
      const bad = await send(`/payments/${p.ref}/check`);
      if (bad) say(bad);
    },
    refund = (p: Row) =>
      ask({
        title: 'Mark as refunded?',
        text: `This takes ${cash(p.amount, p.currency)} out of your totals. It does not send money: ${
          p.hand ? 'pay it back the way you received it.' : `do that in your ${p.by} dashboard.`
        }${p.what.endsWith('plan') ? ' Their plan stays as it is until you change it.' : ''}`,
        fields: [
          ...(p.n && !p.gone
            ? [{ k: 'take', name: `Also take back the ${plural(p.n, 'credit')}, as far as they still have them`, type: 'check' }]
            : []),
          { k: 'why', name: 'Reason, only for the admin log', optional: true },
        ],
        yes: 'Mark as refunded',
        go: (v) => send(`/payments/${p.ref}/refunded`, { take: !!v.take, why: v.why }),
      });
  return (
    <table className="t rows bare roomy">
      <thead>
        <tr>
          <th scope="col">Date</th>
          {!bare && <th scope="col">Customer</th>}
          <th scope="col">Bought</th>
          <th scope="col" className="r">
            Amount
          </th>
          <th scope="col">Status</th>
          <th scope="col">How</th>
          <th scope="col">
            <span className="vh">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => {
          const [name, tone] = STATUS[p.status] || [p.status, 'grey'];
          return (
            <tr key={p.ref}>
              <td className="gy nw">{date(p.at)}</td>
              {!bare && (
                <td className="m1">
                  <CustomerLink ws={p.ws} name={p.name} gone={p.gone} />
                </td>
              )}
              <td className={bare ? 'm1' : ''}>{p.what}</td>
              <td className="r am">{cash(p.amount, p.currency)}</td>
              <td className="m2">
                <Pill tone={tone}>{name}</Pill>
              </td>
              <td className="gy how">
                {p.how}
                {p.by && ', ' + p.by}
                <small className="dt">{p.ref}</small>
              </td>
              <td className="r">
                {p.status === 'paid' && (
                  <button type="button" className="b s" onClick={() => refund(p)}>
                    Mark refunded
                  </button>
                )}
                {['pending', 'left', 'failed'].includes(p.status) && !p.hand && (
                  <button type="button" className="b s" onClick={() => void check(p)}>
                    Check again
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const TELL = { k: 'tell', name: 'Tell them by email', type: 'check', val: 'yes' },
  WHY = { k: 'why', name: 'Reason, only for the admin log', optional: true };
/** The questions about one customer. */
export function useCustomerActions(x: Row, reload: () => void) {
  const { ask, go, me } = useDesk(),
    send = useSend(reload),
    at = '/customers/' + x.id,
    paid = (when: (v: Record<string, string>) => boolean) => [
      {
        k: 'paid',
        name: 'What they paid you outside Leadyard',
        type: 'number',
        optional: true,
        hint: 'For example a bank transfer. It is added to your revenue.',
        when,
      },
      {
        k: 'cur',
        name: 'Paid in',
        val: me.currency,
        options: CURRENCIES.map((c) => [c, c === 'NGN' ? 'Naira' : 'US dollars'] as [string, string]),
        when: (v: Record<string, string>) => when(v) && Number(v.paid) > 0,
      },
    ];
  return {
    credits: () =>
      ask({
        title: 'Change the credits of ' + x.name,
        text: `They have ${plural(x.credits, 'credit')} now.`,
        fields: [
          {
            k: 'way',
            name: 'What to do',
            val: 'add',
            options: [
              ['add', 'Add credits'],
              ['take', 'Take credits away'],
            ],
          },
          { k: 'n', name: 'How many', type: 'number' },
          ...paid((v) => v.way === 'add'),
          WHY,
          TELL,
        ],
        yes: 'Save',
        go: (v) => {
          const n = Number(v.n);
          if (!Number.isInteger(n) || n <= 0) return 'Type a whole number above zero.';
          return send(at + '/credits', {
            n: v.way === 'take' ? -n : n,
            paid: v.way === 'add' ? v.paid || 0 : 0,
            cur: v.cur || me.currency,
            why: v.why,
            tell: !!v.tell,
          });
        },
      }),
    plan: () => {
      const paidPlan = (v: Record<string, string>) => v.plan !== 'free';
      ask({
        title: 'Change the plan of ' + x.name,
        text: `They are on ${x.planName} now${x.until ? ', until ' + date(x.until) : ''}. The same plan again adds time to it.`,
        fields: [
          {
            k: 'plan',
            name: 'Plan',
            val: x.plan === 'free' ? 'starter' : x.plan,
            options: PLAN_IDS.filter((p) => p !== 'free' || x.plan !== 'free').map((p) => [p, PLANS[p].name] as [string, string]),
          },
          { k: 'months', name: 'For how many months', type: 'number', val: '1', when: paidPlan },
          {
            k: 'then',
            name: 'When that time is over',
            val: 'stop',
            when: (v) => paidPlan(v) && x.hasCard,
            options: [
              ['stop', 'Back to Free'],
              ['renew', 'Charge their saved card each month'],
            ],
          },
          ...paid(paidPlan),
          { k: 'credits', name: 'Also add one month of credits', type: 'check', val: 'yes', when: paidPlan },
          WHY,
          TELL,
        ],
        yes: 'Change plan',
        go: (v) =>
          send(at + '/plan', {
            plan: v.plan,
            months: v.months,
            credits: !!v.credits,
            renew: v.then === 'renew' && x.hasCard,
            paid: v.paid || 0,
            cur: v.cur || me.currency,
            why: v.why,
            tell: !!v.tell,
          }),
      });
    },
    pause: () =>
      x.paused
        ? ask({
            title: `Open ${x.name} again?`,
            text: 'Everyone in the team can log in again, and automations that were on carry on where they stopped.',
            fields: [WHY, TELL],
            yes: 'Open again',
            go: (v) => send(at + '/pause', { on: false, why: v.why, tell: !!v.tell }),
          })
        : ask({
            title: `Pause ${x.name}?`,
            text: 'Nobody in the team can use Leadyard, automations stop, their API keys do not work and their card is not charged. Everything is kept, and you can undo this at any time.',
            fields: [WHY, TELL],
            yes: 'Pause',
            danger: true,
            go: (v) => send(at + '/pause', { on: true, why: v.why, tell: !!v.tell }),
          }),
    remove: () =>
      ask({
        title: `Delete ${x.name} for good?`,
        text: `Their ${x.leads ? plural(x.leads, 'lead') : 'leads'}, messages, automations and credits are deleted, and so are people who are in no other team. This cannot be undone. Payments stay in your books.`,
        fields: [{ k: 'name', name: `Type “${x.name}” to confirm` }, WHY],
        yes: 'Delete for good',
        danger: true,
        go: async (v) => {
          const bad = await send(at + '/delete', v);
          if (!bad) go('customers');
          return bad;
        },
      }),
    autosOff: () =>
      ask({
        title: 'Turn off all automations of ' + x.name + '?',
        text: 'They can turn them on again themselves. Pause the customer to prevent that.',
        yes: 'Turn off',
        go: () => send(at + '/autos/off'),
      }),
  };
}
/** Everything that can be done for one person. */
export function useUserActions(reload: () => void) {
  const { ask, me } = useDesk(),
    send = useSend(reload);
  return (u: Row) => {
    const act = (what: string) => send(`/people/${u.id}/${what}`),
      sure = (name: string, title: string, text: string, what: string, yes: string, danger = false) => ({
        name,
        go: () => ask({ title, text, yes, danger, go: () => act(what) }),
      }),
      self = u.email === me.email;
    ask({
      title: u.name || u.email,
      text: [
        u.name ? u.email : '',
        `${u.verified ? 'Email confirmed' : 'Email not confirmed'}. Two-step sign-in is ${u.two ? 'on' : 'off'}.`,
        `Signed in on ${plural(u.devices, 'device')}. Last seen: ${u.seen ? agoIn(u.seen) : 'never'}.`,
        u.blocked ? `Blocked since ${date(u.blocked)}.` : '',
        u.admin ? 'This is an admin.' : '',
      ]
        .filter(Boolean)
        .join('\n'),
      no: 'Close',
      more: [
        ...(u.verified
          ? [
              sure(
                'Send a password link',
                'Send a password link?',
                `We email ${u.email} a link to choose a new password. It works for one hour.`,
                'reset',
                'Send it',
              ),
            ]
          : [
              sure(
                'Send a new code',
                'Send a new code?',
                `We email ${u.email} a new code to confirm the address.`,
                'code',
                'Send it',
              ),
              sure(
                'Confirm the email',
                'Confirm this address by hand?',
                `Only do this when you know that ${u.email} belongs to them.`,
                'confirm',
                'Confirm it',
              ),
            ]),
        ...(u.devices
          ? [sure('Sign out everywhere', 'Sign out everywhere?', 'They have to log in again on every device.', 'out', 'Sign out')]
          : []),
        ...(u.two && !u.admin
          ? [
              sure(
                'Turn off two-step sign-in',
                'Turn off two-step sign-in?',
                'For someone who lost their phone. Make sure it is really them: after this, the password is enough.',
                'two',
                'Turn it off',
                true,
              ),
            ]
          : []),
        ...(u.admin || self
          ? []
          : [
              u.blocked
                ? sure('Unblock', 'Let them in again?', 'They can log in as before.', 'unblock', 'Unblock')
                : sure(
                    'Block',
                    'Block this person?',
                    'They are signed out and cannot log in, in any team. Automations of their team keep running. To stop those too, pause the customer.',
                    'block',
                    'Block',
                    true,
                  ),
              sure(
                'Delete',
                'Delete this person?',
                `The account of ${u.email} is deleted and leaves every team. This cannot be undone.`,
                'delete',
                'Delete for good',
                true,
              ),
            ]),
      ],
    });
  };
}
