// The currency someone pays in: their own choice, or what fits their time zone until they choose.
import { CURRENCIES } from '../shared/plans.ts';
import type { Cur } from '../shared/plans.ts';

export function payCur(): Cur {
  try {
    const kept = CURRENCIES.find((c) => c === localStorage.getItem('cur'));
    if (kept) return kept;
  } catch {
    // Storage can be switched off in the browser.
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone === 'Africa/Lagos' ? 'NGN' : 'USD';
}
export function keepCur(c: Cur) {
  try {
    localStorage.setItem('cur', c);
  } catch {
    // The choice then lasts until the page is closed.
  }
}
