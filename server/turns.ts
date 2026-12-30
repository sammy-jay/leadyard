// Lets several servers work on one database, which is how Vercel runs an app. A server changes something only while it is
// its turn, and hands the turn on while it waits for the outside world. With one server that is always on, none of this happens.
import { AsyncLocalStorage } from 'node:async_hooks';
import { get, run } from './db.ts';

/** Filled in by share.ts. `back`: this work had the turn before and must be able to finish. */
export interface Door {
  enter: (back?: boolean) => Promise<void>;
  /** Resolves once every change made so far is in MongoDB. */
  leave: () => Promise<void>;
}
let door: Door | null = null;
export const share = (d: Door | null) => {
  door = d;
};
export const sharing = () => !!door;

const mine = new AsyncLocalStorage<{ in: boolean; over?: boolean }>();
/** Runs fn while no other server changes anything. */
export async function turn<T>(fn: () => Promise<T>): Promise<T> {
  if (!door) return fn();
  const t: { in: boolean; over?: boolean } = { in: true },
    end = async () => {
      // Something was started in here without later(), and it gave the turn away. What we changed must be saved all the same.
      t.over = true;
      if (!t.in) await door!.enter(true);
      t.in = false;
      await door!.leave();
    };
  await door.enter();
  return mine.run(t, async () => {
    let r: T;
    try {
      r = await fn();
    } catch (e) {
      await end();
      throw e;
    }
    await end();
    return r;
  });
}
/** For everything slow: other companies' servers, email, websites. What was changed until now is saved first. */
export async function away<T>(fn: () => Promise<T>): Promise<T> {
  const t = mine.getStore();
  if (!door || !t?.in) return fn();
  t.in = false;
  await door.leave();
  try {
    return await fn();
  } finally {
    if (!t.over) {
      await door.enter(true);
      // It may have ended, or come back by another way, while we waited.
      if (t.over || t.in) await door.leave();
      else t.in = true;
    }
  }
}
/** Promise.all for jobs that change things: each takes turns by itself. */
export const together = <T>(jobs: (() => Promise<T>)[]): Promise<T[]> =>
  away(() => Promise.all(jobs.map((j) => (door ? turn(j) : j()))));

const open = new Set<Promise<void>>();
/** Starts something that nobody waits for. On Vercel the server stays until it is finished. */
export function later(what: string, fn: () => Promise<unknown>) {
  const p: Promise<void> = turn(fn).then(
    () => {},
    (e) => console.error(what + ':', e instanceof Error ? e.message : e),
  );
  if (!door) return;
  open.add(p);
  void p.then(() => open.delete(p));
}
/** Waits for everything that later() started. */
export async function settled() {
  while (open.size) await Promise.all(open);
}

const here = new Set<string>();
/** Reserves something, so that it is not done twice at the same time. The time is only for a server that dies halfway. */
export function claim(id: string, ms = 6 * 6e4): boolean {
  if (!door) return !here.has(id) && !!here.add(id);
  if (get('SELECT 1 FROM claims WHERE id=? AND until>?', id, Date.now())) return false;
  run('INSERT OR REPLACE INTO claims(id,until) VALUES(?,?)', id, Date.now() + ms);
  return true;
}
export function unclaim(id: string) {
  here.delete(id);
  if (door) run('DELETE FROM claims WHERE id=?', id);
}
/** Waits until it can be reserved, does the work and lets go. */
export async function alone<T>(id: string, fn: () => Promise<T>): Promise<T> {
  for (let i = 0; !claim(id, 9e4); i++) {
    if (i > 600) throw new Error('This is taking too long. Try again in a minute.');
    await away(() => new Promise((r) => setTimeout(r, 200)));
  }
  try {
    return await fn();
  } finally {
    unclaim(id);
  }
}
