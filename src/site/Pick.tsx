'use client';
// The button on each plan. A visitor goes to sign-up, and a signed-in owner changes plan on the spot.
import React from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '../api';
import type { Cur, PlanId } from '../../shared/plans.ts';

export type Me = { in: boolean; owner?: boolean; plan?: PlanId; next?: PlanId | null } | null;
export function useMe() {
  const [me, set] = React.useState<Me>(null);
  React.useEffect(() => {
    api('GET', '/auth/me').then(set, () => {});
  }, []);
  return me;
}
export function Pick({ me, plan, name, cur }: { me: Me; plan: PlanId; name: string; cur: Cur }) {
  const [busy, setBusy] = React.useState(false),
    [err, setErr] = React.useState(''),
    router = useRouter(),
    cls = 'b x' + (plan === 'growth' ? '' : ' p');
  if (!me?.in)
    return (
      <Link className={cls} href={'/signup' + (plan === 'free' ? '' : '?plan=' + plan)}>
        {name}
      </Link>
    );
  const mine = me.plan === plan;
  if (mine || plan === 'free' || !me.owner)
    return (
      <Link className={cls} href="/credits">
        {mine ? 'Your plan' : plan === 'free' ? 'Go to Billing' : 'Only the owner can choose'}
      </Link>
    );
  const choose = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await api('POST', '/app/plan', { plan, cur });
      if (r.url) location.href = r.url;
      else router.push('/credits?say=' + encodeURIComponent(r.say));
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className={cls} disabled={busy} onClick={() => void choose()}>
        {busy ? 'One moment…' : name}
      </button>
      {err && <span role="alert">{err}</span>}
    </>
  );
}
