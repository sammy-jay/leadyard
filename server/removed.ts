// People who asked to be taken off Leadyard. We keep only a scrambled form of their address, to recognise it if it comes back.
import { all, clock, get, run, tx } from './db.ts';
import { env } from './env.ts';
import { hmac } from './crypto.ts';
import { emit } from './workspace.ts';

const plain = (v: string) => {
  const t = v.trim().toLowerCase(),
    digits = t.replace(/\D/g, '');
  // 0803 555 0101 and +234 803 555 0101 are the same phone, so only the last nine digits count.
  return /^[+\d\s().-]+$/.test(t) && digits.length >= 7 ? digits.slice(-9) : t;
};
const scramble = (v: string) => hmac('sha256', env.secret, 'removed:' + plain(v));
export const isRemoved = (v?: string | null) => !!v?.trim() && !!get('SELECT 1 FROM removed WHERE hash=?', scramble(v));

/** Everyone we hold with this email address or phone number, in every workspace. */
export function holders(v: string) {
  const p = plain(v);
  return v.includes('@')
    ? all('SELECT * FROM prospects WHERE lower(email)=?', p)
    : all('SELECT * FROM prospects WHERE phone IS NOT NULL').filter((x) => plain(x.phone) === p);
}
/** Deletes every record with this email address or phone number, and blocks it from now on. */
export function forget(v: string): number {
  const found = holders(v),
    touched = new Set<string>();
  tx(() => {
    const block = (x: string) => run('INSERT OR IGNORE INTO removed(hash,at) VALUES(?,?)', scramble(x), clock.now());
    block(v);
    for (const p of found) {
      if (p.ext) block(p.ext);
      for (const t of ['leads', 'events', 'reveals', 'research', 'signals', 'tasks', 'runs', 'convs', 'deals'])
        all(`SELECT DISTINCT ws FROM ${t} WHERE prospect=?`, p.id).forEach((x) => touched.add(x.ws));
      for (const t of ['leads', 'events', 'reveals', 'research', 'signals', 'tasks', 'runs', 'convs'])
        run(`DELETE FROM ${t} WHERE prospect=?`, p.id);
      // A deal is the customer's own sales record, so its value stays and the name goes.
      run("UPDATE deals SET name='Removed at their request', prospect=NULL WHERE prospect=?", p.id);
      run('UPDATE links SET prospect=NULL WHERE prospect=?', p.id);
      run('UPDATE activity SET prospect=NULL WHERE prospect=?', p.id);
      run("UPDATE ledger SET what='AI phone call' WHERE what=?", 'AI phone call to ' + p.name);
      run('DELETE FROM prospects WHERE id=?', p.id);
      if (p.ws) touched.add(p.ws);
    }
  });
  touched.forEach((ws) => emit(ws, ['catalog', 'leads', 'convs', 'tasks', 'deals', 'autos', 'reveals', 'stats']));
  return found.length;
}
