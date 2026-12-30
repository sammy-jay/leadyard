import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import crypto from 'node:crypto';

/** The server's working copy, in memory. MongoDB is where everything is kept: see store.ts. */
export const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys=ON; PRAGMA recursive_triggers=ON;');
db.exec(`
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, contact TEXT NOT NULL, pass TEXT, totp TEXT, two INTEGER DEFAULT 0, google TEXT, created INTEGER, verified INTEGER NOT NULL DEFAULT 1, blocked INTEGER, seen INTEGER);
CREATE TABLE IF NOT EXISTS workspaces(id TEXT PRIMARY KEY, settings TEXT NOT NULL, credits INTEGER NOT NULL, max_credits INTEGER NOT NULL, pay_auth TEXT, form_key TEXT UNIQUE, created INTEGER, plan TEXT NOT NULL DEFAULT 'free', plan_until INTEGER, plan_next TEXT, plan_tries INTEGER NOT NULL DEFAULT 0, paused INTEGER, memo TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS members(id TEXT PRIMARY KEY, ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, user TEXT, email TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, cap TEXT NOT NULL, created INTEGER, UNIQUE(ws,email));
CREATE INDEX IF NOT EXISTS members_user ON members(user);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user TEXT NOT NULL, ws TEXT NOT NULL, seen INTEGER, created INTEGER, pending INTEGER DEFAULT 0, admin INTEGER);
CREATE TABLE IF NOT EXISTS tokens(hash TEXT PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL, exp INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS prospects(id TEXT PRIMARY KEY, ws TEXT, ty TEXT NOT NULL, name TEXT NOT NULL, email TEXT, phone TEXT, url TEXT, data TEXT NOT NULL, sig TEXT, sig_at INTEGER, source TEXT, ext TEXT, checked INTEGER, created INTEGER, UNIQUE(ws,ext));
CREATE INDEX IF NOT EXISTS prospects_ws ON prospects(ws,ty);
CREATE TABLE IF NOT EXISTS signals(ws TEXT NOT NULL, prospect TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(ws,prospect));
CREATE TABLE IF NOT EXISTS leads(ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, prospect TEXT NOT NULL REFERENCES prospects(id), list TEXT NOT NULL, status TEXT NOT NULL, auto TEXT DEFAULT '', note TEXT DEFAULT '', opt_in INTEGER DEFAULT 0, created INTEGER, touched INTEGER, PRIMARY KEY(ws,prospect));
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, ws TEXT NOT NULL, prospect TEXT NOT NULL, t TEXT NOT NULL, c TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS events_p ON events(ws,prospect,at);
CREATE TABLE IF NOT EXISTS reveals(ws TEXT NOT NULL, prospect TEXT NOT NULL, kind TEXT NOT NULL, PRIMARY KEY(ws,prospect,kind));
CREATE TABLE IF NOT EXISTS research(ws TEXT NOT NULL, prospect TEXT NOT NULL, text TEXT NOT NULL, PRIMARY KEY(ws,prospect));
CREATE TABLE IF NOT EXISTS searches(id TEXT PRIMARY KEY, ws TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, f TEXT NOT NULL, alert INTEGER NOT NULL, checked INTEGER NOT NULL, created INTEGER, word TEXT, site TEXT);
CREATE TABLE IF NOT EXISTS finds(id TEXT PRIMARY KEY, ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, user TEXT, type TEXT NOT NULL, name TEXT NOT NULL, asked TEXT NOT NULL, ids TEXT NOT NULL, total INTEGER NOT NULL, source TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS finds_ws ON finds(ws,at);
CREATE TABLE IF NOT EXISTS autos(id TEXT PRIMARY KEY, ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, name TEXT NOT NULL, live INTEGER NOT NULL DEFAULT 0, nodes TEXT NOT NULL, edges TEXT NOT NULL, rules TEXT NOT NULL, tick_at INTEGER, warned INTEGER DEFAULT 0, created INTEGER);
CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, ws TEXT NOT NULL, auto TEXT NOT NULL REFERENCES autos(id) ON DELETE CASCADE, prospect TEXT, node TEXT, status TEXT NOT NULL, res TEXT DEFAULT '', wake INTEGER, vars TEXT NOT NULL, credits INTEGER DEFAULT 0, replied INTEGER DEFAULT 0, started INTEGER, updated INTEGER);
CREATE INDEX IF NOT EXISTS runs_wake ON runs(status,wake);
CREATE INDEX IF NOT EXISTS runs_auto ON runs(auto,started);
CREATE TABLE IF NOT EXISTS hits(auto TEXT NOT NULL REFERENCES autos(id) ON DELETE CASCADE, node TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(auto,node));
CREATE TABLE IF NOT EXISTS convs(id TEXT PRIMARY KEY, ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, prospect TEXT, who TEXT NOT NULL, ch TEXT NOT NULL, addr TEXT DEFAULT '', want TEXT NOT NULL, sum TEXT NOT NULL, draft TEXT NOT NULL, unread INTEGER DEFAULT 1, sent INTEGER DEFAULT 0, inbound INTEGER DEFAULT 0, last_in INTEGER, offer TEXT, updated INTEGER);
CREATE INDEX IF NOT EXISTS convs_ws ON convs(ws,updated);
CREATE TABLE IF NOT EXISTS msgs(id TEXT PRIMARY KEY, conv TEXT NOT NULL REFERENCES convs(id) ON DELETE CASCADE, side INTEGER NOT NULL, text TEXT NOT NULL, subject TEXT, ext TEXT, status TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS msgs_conv ON msgs(conv,at);
CREATE UNIQUE INDEX IF NOT EXISTS msgs_ext ON msgs(ext) WHERE ext IS NOT NULL;
CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, kind TEXT NOT NULL, who TEXT NOT NULL, prospect TEXT, what TEXT NOT NULL, due INTEGER NOT NULL, auto TEXT DEFAULT '', text TEXT NOT NULL, done INTEGER, run TEXT, told INTEGER DEFAULT 0, created INTEGER);
CREATE TABLE IF NOT EXISTS deals(id TEXT PRIMARY KEY, ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, prospect TEXT, name TEXT NOT NULL, val INTEGER NOT NULL, stage TEXT NOT NULL, next TEXT NOT NULL, touched INTEGER, created INTEGER);
CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY, ws TEXT NOT NULL, user TEXT, auto TEXT, kind TEXT NOT NULL, what TEXT NOT NULL, place TEXT NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ledger_ws ON ledger(ws,at);
CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY, ws TEXT NOT NULL, kind TEXT NOT NULL, ch TEXT NOT NULL, prospect TEXT, auto TEXT, credits INTEGER DEFAULT 0, sig INTEGER DEFAULT 0, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS activity_ws ON activity(ws,at);
CREATE TABLE IF NOT EXISTS imports(id TEXT PRIMARY KEY, ws TEXT NOT NULL, name TEXT NOT NULL, rows INTEGER, filled INTEGER, credits INTEGER, at INTEGER);
CREATE TABLE IF NOT EXISTS api_keys(id TEXT PRIMARY KEY, ws TEXT NOT NULL, name TEXT NOT NULL, hash TEXT UNIQUE NOT NULL, mask TEXT NOT NULL, used INTEGER, created INTEGER);
CREATE TABLE IF NOT EXISTS conns(ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, app TEXT NOT NULL, mode TEXT NOT NULL, label TEXT NOT NULL, config TEXT NOT NULL, route TEXT, error TEXT, created INTEGER, PRIMARY KEY(ws,app));
CREATE INDEX IF NOT EXISTS conns_route ON conns(app,route);
CREATE TABLE IF NOT EXISTS links(id TEXT PRIMARY KEY, ws TEXT NOT NULL, prospect TEXT, run TEXT, auto TEXT, kind TEXT NOT NULL, url TEXT, at INTEGER);
CREATE TABLE IF NOT EXISTS payments(ref TEXT PRIMARY KEY, ws TEXT NOT NULL, user TEXT, n INTEGER NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL, at INTEGER, plan TEXT, currency TEXT, provider TEXT, ext TEXT);
CREATE INDEX IF NOT EXISTS payments_ws ON payments(ws,at);
CREATE TABLE IF NOT EXISTS contacts(id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, topic TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, done INTEGER);
CREATE TABLE IF NOT EXISTS claims(id TEXT PRIMARY KEY, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS limits(id TEXT PRIMARY KEY, tries TEXT NOT NULL, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS removed(hash TEXT PRIMARY KEY, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mails(id TEXT PRIMARY KEY, mail TEXT NOT NULL, tries INTEGER NOT NULL, next_at INTEGER NOT NULL, created INTEGER);
CREATE TABLE IF NOT EXISTS ai_use(ws TEXT NOT NULL, at INTEGER NOT NULL, calls INTEGER NOT NULL, tin INTEGER NOT NULL, tout INTEGER NOT NULL, PRIMARY KEY(ws,at));
CREATE TABLE IF NOT EXISTS admin_log(id INTEGER PRIMARY KEY, email TEXT NOT NULL, what TEXT NOT NULL, ws TEXT, user TEXT, target TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '', why TEXT NOT NULL DEFAULT '', n INTEGER, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS admin_log_ws ON admin_log(ws,at);
`);
export interface Table {
  name: string;
  cols: string[];
  key: string[];
  /** Its key is a number the database hands out. */
  numbered: boolean;
}
export const TABLES = new Map(
  (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map(({ name }) => {
    const c = db.prepare(`SELECT name,type,pk FROM pragma_table_info('${name}')`).all() as {
        name: string;
        type: string;
        pk: number;
      }[],
      key = c.filter((x) => x.pk).sort((a, b) => a.pk - b.pk);
    const t: Table = {
      name,
      cols: c.map((x) => x.name),
      key: key.map((x) => x.name),
      numbered: key.length === 1 && key[0].type === 'INTEGER',
    };
    return [name, t];
  }),
);
/** From now on, notes the key of every row that is added, changed or removed, also by a cascade. A rollback removes the note. */
export function watchWrites() {
  db.exec('CREATE TABLE _dirty(t TEXT NOT NULL, k TEXT NOT NULL)');
  for (const { name, key } of TABLES.values())
    for (const [when, sides] of [
      ['INSERT', ['NEW']],
      ['UPDATE', ['OLD', 'NEW']],
      ['DELETE', ['OLD']],
    ] as [string, string[]][])
      db.exec(
        `CREATE TRIGGER _${name}_${when} AFTER ${when} ON ${name} BEGIN ${sides
          .map((s) => `INSERT INTO _dirty VALUES('${name}',json_array(${key.map((k) => s + '.' + k).join(',')}));`)
          .join(' ')} END`,
      );
}
let written = () => {};
export const onWrite = (f: () => void) => {
  written = f;
};

let depth = 0;
type Args = SQLInputValue[];
const cache = new Map<string, ReturnType<typeof db.prepare>>();
const st = (sql: string) => {
  let s = cache.get(sql);
  if (!s) cache.set(sql, (s = db.prepare(sql)));
  return s;
};
export const all = <T = any>(sql: string, ...a: Args) => st(sql).all(...a) as T[];
export const get = <T = any>(sql: string, ...a: Args) => st(sql).get(...a) as T | undefined;
export const run = (sql: string, ...a: Args) => {
  const r = st(sql).run(...a);
  if (!depth) written();
  return r;
};
export const insert = (table: string, row: Record<string, SQLInputValue>) => {
  const k = Object.keys(row);
  return run(`INSERT INTO ${table}(${k.join(',')}) VALUES(${k.map(() => '?').join(',')})`, ...Object.values(row));
};

/** Runs fn atomically. fn must be synchronous. */
export function tx<T>(fn: () => T): T {
  if (depth) return fn();
  db.exec('BEGIN IMMEDIATE');
  depth++;
  let ok = false;
  try {
    const r = fn();
    db.exec('COMMIT');
    ok = true;
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    depth--;
    if (ok) written();
  }
}
export const id = (p: string) => p + '_' + crypto.randomBytes(9).toString('base64url');

/** Current time. Tests move it forward to run multi-day automations in milliseconds. */
export const clock = { offset: 0, now: () => Date.now() + clock.offset };
