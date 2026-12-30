import './setup.ts';
import { all, clock, get, id, insert, run } from '../server/db.ts';
import { seal } from '../server/crypto.ts';
import '../server/alerts.ts';
import { samples } from '../server/samples.ts';
import { createWorkspace, patchSettings } from '../server/workspace.ts';
import { RULES, auto, setLive, tick } from '../server/engine.ts';
import { at } from '../shared/time.ts';
import { graph } from '../shared/blocks.ts';
import type { Graph } from '../shared/blocks.ts';
import type { Row } from '../shared/leads.ts';

export { all, clock, get, run };
export const TZ = 'Africa/Lagos',
  HOUR = 36e5,
  DAY = 864e5;
samples();
/** Moves the clock to a time on the next Monday, so weekday rules behave the same every day the tests run. */
export function monday(h = 9) {
  let t = at(clock.now(), TZ, h, 0, 1);
  while (new Date(t).getUTCDay() !== 1) t += DAY;
  clock.offset += t - clock.now();
}
export const later = (ms: number) => {
  clock.offset += ms;
};
/** Ticks until nothing more is due. */
export async function settle() {
  for (let i = 0; i < 8; i++) await tick();
}
let n = 0;
export function workspace(o: { credits?: number; apps?: string[]; plan?: string; set?: (s: any) => void } = {}) {
  const u = {
    id: id('u'),
    email: `owner${++n}@test.example`,
    name: 'Ada Test',
    contact: `owner${n}@test.example`,
    created: clock.now(),
  };
  insert('users', u);
  const ws = createWorkspace(u, 'Testco', o.credits ?? 1000);
  run('UPDATE workspaces SET plan=?,plan_until=? WHERE id=?', o.plan ?? 'agency', clock.now() + 3650 * DAY, ws);
  for (const app of o.apps ?? ['gm', 'wa', 'tt', 'ig', 'ph', 'ca', 'gs'])
    insert('conns', { ws, app, mode: 'test', label: 'Test mode', config: seal({}), created: clock.now() });
  patchSettings(ws, (s) => {
    s.cfg.warm = false;
    s.icp.ind = ['Restaurants', 'Hotels', 'Fintech', 'Health', 'Beauty'];
    s.icp.city = ['Lagos', 'Abuja'];
    o.set?.(s);
  });
  return ws;
}
export function make(ws: string, g: Graph | Parameters<typeof graph>, rules: Partial<typeof RULES> = {}, on = true) {
  const G = Array.isArray(g) ? graph(...g) : g,
    aid = id('a');
  insert('autos', {
    id: aid,
    ws,
    name: 'Test automation',
    live: 0,
    nodes: JSON.stringify(G.nodes),
    edges: JSON.stringify(G.edges),
    rules: JSON.stringify(rules),
    tick_at: clock.now(),
    created: clock.now(),
  });
  if (on) setLive(auto(aid)!, true);
  return auto(aid)!;
}
export const sent = (ws: string): Row[] =>
  all('SELECT m.*,c.ch,c.prospect FROM msgs m JOIN convs c ON c.id=m.conv WHERE c.ws=? AND m.side>0 ORDER BY m.at,m.rowid', ws);
export const runs = (aid: string): Row[] => all('SELECT * FROM runs WHERE auto=? ORDER BY rowid', aid);
export const biz = all(
  "SELECT id,name,email,phone FROM prospects WHERE ty='biz' AND email IS NOT NULL AND phone IS NOT NULL ORDER BY rowid",
) as Row[];
export const credits = (ws: string) => get('SELECT credits FROM workspaces WHERE id=?', ws)!.credits as number;
