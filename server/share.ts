// The database when several servers use it at once. Each keeps its own copy in memory (db.ts). Every saved change gets the
// next number in the "changes" collection, so a server knows what it missed and reads only that. See also turns.ts.
import { all, db, get, onWrite, TABLES } from './db.ts';
import { onEmit, tell } from './workspace.ts';
import type { ClientSession, Collection, Db, MongoClient } from 'mongodb';
import { share, sharing, turn } from './turns.ts';

type Doc = any;
type Told = { ws: string; slices: string[]; toast?: string };
export interface Op {
  table: string;
  id: any;
  doc: Doc | null;
}
interface Parts {
  client: MongoClient;
  base: Db;
  lock: Collection<any>;
  owner: { owner: string; host: string; pid: number };
  take: () => Op[];
  put: (ops: Op[], session: ClientSession) => Promise<void>;
  toRow: (t: Doc, d: Doc) => Record<string, any>;
}
export class Busy extends Error {}

let P: Parts,
  changes: Collection<any>,
  /** The last change this copy contains. */
  seen = -1,
  /** This copy has something MongoDB does not. It must be read again. */
  stale = true,
  held = false,
  leaving = false,
  holders = 0,
  since = 0,
  dirty = false,
  beat: ReturnType<typeof setInterval> | undefined,
  told: Told[] = [],
  /** What was told to open screens lately, by the number of the change. */
  recent: { n: number; told: Told[] }[] = [];
const ME = 'server',
  LIMIT = 20_000,
  sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One after the other. */
const queue = () => {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(f: () => Promise<T>): Promise<T> => {
    const p = last.then(f);
    last = p.catch(() => {});
    return p;
  };
};
const reading = queue(),
  saving = queue();

// ---- Reading what others changed ----
/** The whole database again, in one step, so nobody sees half of it. */
async function readAll() {
  const n = (await P.lock.findOne({ _id: ME }))?.n || 0,
    T = [...TABLES.values()],
    L = await Promise.all(
      T.map((t) =>
        P.base
          .collection<Doc>(t.name)
          .find({}, { sort: t.numbered ? { _id: 1 } : { _n: 1 }, batchSize: 5000, allowDiskUse: true })
          .toArray(),
      ),
    );
  apply(() => {
    for (const t of T) db.exec('DELETE FROM ' + t.name);
    T.forEach((t, i) => L[i].forEach((d) => add(t.name, P.toRow(t, d))));
  });
  // From here on everything in the copy came from MongoDB.
  db.exec('DELETE FROM _dirty');
  dirty = stale = false;
  seen = n;
  recent = [];
}
const add = (table: string, r: Record<string, any>) => {
  const k = Object.keys(r);
  db.prepare(`INSERT INTO ${table}(${k.join(',')}) VALUES(${k.map(() => '?').join(',')})`).run(...Object.values(r));
};
/** Puts rows from MongoDB in place. They are complete by themselves, so nothing is checked or removed along with them. */
function apply(f: () => void) {
  db.exec('PRAGMA foreign_keys=OFF; BEGIN IMMEDIATE');
  try {
    f();
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    db.exec('PRAGMA foreign_keys=ON');
  }
}
async function readTo(n: number) {
  if (stale) return readAll();
  if (n === seen) return;
  const L = n > seen ? await changes.find({ _id: { $gt: seen, $lte: n } }, { sort: { _id: 1 } }).toArray() : [];
  if (n < seen || L.length !== n - seen) return readAll();
  const keys = new Map<string, Set<any>>();
  for (const c of L) for (const [t, id] of c.ops) if (TABLES.has(t)) (keys.get(t) || keys.set(t, new Set()).get(t)!).add(id);
  const got = await Promise.all(
    [...keys].map(async ([t, ids]) => ({
      t: TABLES.get(t)!,
      ids,
      docs: await P.base
        .collection<Doc>(t)
        .find({ _id: { $in: [...ids] } })
        .toArray(),
    })),
  );
  try {
    apply(() => {
      const from = get('SELECT COALESCE(MAX(rowid),0) n FROM _dirty')!.n,
        ours = new Set(all('SELECT DISTINCT t,k FROM _dirty').map((x) => x.t + ' ' + JSON.parse(x.k).join('|')));
      for (const { t, ids } of got)
        for (const id of ids)
          if (!ours.has(t.name + ' ' + id)) db.prepare(`DELETE FROM ${t.name} WHERE ${t.key.join("||'|'||")}=?`).run(id);
      for (const { t, docs } of got) for (const d of docs) if (!ours.has(t.name + ' ' + d._id)) add(t.name, P.toRow(t, d));
      db.prepare('DELETE FROM _dirty WHERE rowid>?').run(from);
    });
  } catch {
    return readAll();
  }
  seen = n;
  for (const c of L) note(c._id, c.told || []);
}
function note(n: number, t: Told[]) {
  recent.push({ n, told: t });
  if (recent.length > 500) recent.shift();
  for (const m of t) tell(m.ws, m.slices, m.toast);
}
let next: Promise<void> | null = null;
/** Brings this copy up to date. Several requests at once share one look. */
export function fresh(): Promise<void> {
  return (next ||= reading(async () => {
    next = null;
    if (held && !stale) return;
    await readTo((await P.lock.findOne({ _id: ME }, { projection: { n: 1 } }))?.n || 0);
  }));
}

// ---- Taking turns ----
let grabbing: Promise<void> | null = null,
  going: Promise<void> | null = null;
async function grab() {
  for (const end = Date.now() + LIMIT; ;) {
    const d = await P.lock
      .findOneAndUpdate(
        {
          _id: ME,
          $or: [
            { owner: null },
            {
              $expr: {
                $lte: [
                  '$beat',
                  {
                    $dateSubtract: { startDate: '$$NOW', unit: 'second', amount: { $cond: [{ $eq: ['$turns', true] }, 15, 30] } },
                  },
                ],
              },
            },
          ],
        },
        [{ $set: { ...P.owner, turns: true, beat: '$$NOW' } }],
        { returnDocument: 'after', maxTimeMS: 4000 },
      )
      .catch((e) => {
        // Held by a server that died while saving. MongoDB frees it within a minute.
        if (e.code === 50) return null;
        throw e;
      });
    if (d) {
      try {
        await reading(async () => {
          await readTo(d.n || 0);
          held = true;
        });
      } catch (e) {
        await letGo();
        throw e;
      }
      since = Date.now();
      holders = 0;
      beat = setInterval(
        () => void P.lock.updateOne({ _id: ME, owner: P.owner.owner }, [{ $set: { beat: '$$NOW' } }]).catch(() => {}),
        5000,
      );
      return;
    }
    if (Date.now() > end) {
      const o = await P.lock.findOne({ _id: ME });
      throw new Busy(
        o && !o.turns
          ? `Another Leadyard server (${o.host}, process ${o.pid}) keeps this database for itself. Stop it, then try again.`
          : 'Leadyard is very busy. Try again in a moment.',
      );
    }
    await sleep(30 + Math.random() * 60);
  }
}
const letGo = () => P.lock.updateOne({ _id: ME, owner: P.owner.owner }, { $set: { owner: null } }).catch(() => {});

/** Everything that changed since last time becomes one numbered change. */
async function store(release: boolean) {
  if (stale) throw new Busy('A change could not be saved. Try again.');
  dirty = false;
  const ops = P.take(),
    say = told.splice(0);
  if (!ops.length && !say.length) return void (release && (await letGo()));
  const session = P.client.startSession(),
    n = seen + 1;
  try {
    await session.withTransaction(
      async () => {
        await P.put(ops, session);
        await changes.insertOne({ _id: n, at: new Date(), ops: ops.map((o) => [o.table, o.id]), told: say }, { session });
        // Last, because everybody waits for this one record. It also proves that it was still our turn.
        const d = await P.lock.updateOne(
          { _id: ME, owner: P.owner.owner, n: n - 1 },
          [{ $set: { beat: '$$NOW', n, ...(release ? { owner: null } : {}) } }],
          { session },
        );
        if (!d.matchedCount) throw new Busy('It took too long to save this. Try again.');
      },
      { timeoutMS: 12_000 },
    );
  } catch (e) {
    // This copy now holds something that was never saved. It is thrown away before anybody uses it again.
    stale = true;
    console.error('A change could not be saved:', (e as Error).message);
    if (release) await letGo();
    throw e instanceof Busy ? e : new Busy('Leadyard cannot save right now. Wait a minute, then try again.');
  } finally {
    await session.endSession().catch(() => {});
  }
  seen = n;
  note(n, say);
}
async function enter(back = false) {
  for (const end = Date.now() + 2 * LIMIT; ;) {
    // After a while newcomers wait, so that another server gets a chance. Work that is under way may always finish.
    if (held && !leaving && !stale && (back || Date.now() - since < 2500)) return void holders++;
    if (Date.now() > end) throw new Busy('Leadyard is very busy. Try again in a moment.');
    if (going) await going.catch(() => {});
    else if (held) await sleep(10);
    else await (grabbing ||= grab().finally(() => (grabbing = null)));
  }
}
async function leave() {
  if (--holders) return saving(() => store(false));
  leaving = true;
  await (going = saving(() => store(true)).finally(() => {
    clearInterval(beat);
    held = leaving = false;
    going = null;
  }));
}

// ---- For boot.ts, handler.ts and the events address ----
export async function openShared(p: Parts) {
  P = p;
  changes = p.base.collection<Doc>('changes');
  await Promise.all([
    changes.createIndex({ at: 1 }, { expireAfterSeconds: 86400 }),
    // Once the database is shared, every server that starts later takes turns as well.
    p.lock.updateOne({ _id: ME }, [{ $set: { shared: true, owner: { $ifNull: ['$owner', null] }, n: { $ifNull: ['$n', 0] } } }], {
      upsert: true,
    }),
  ]);
  await reading(readAll);
  onWrite(() => {
    dirty = true;
  });
  onEmit((m) => {
    told.push(m);
    dirty = true;
  });
  share({ enter, leave });
}
export const closeShared = () => share(null);
/** Answers one request on a copy that is up to date. */
export async function visit<T>(changesThings: boolean, fn: () => Promise<T>): Promise<T> {
  if (!sharing()) return fn();
  if (changesThings) return turn(fn);
  await fresh();
  const r = await fn();
  // Reading can leave a small trace, such as when someone was last here.
  if (dirty && !held) await turn(async () => {});
  return r;
}
/** What open screens of a workspace have to load again since change n. Null when that is too long ago to say. */
export function toldSince(ws: string, n: number): { n: number; news: Told[] | null } {
  const from = recent[0]?.n ?? seen + 1;
  return {
    n: seen,
    news:
      n === seen
        ? []
        : n > seen || n + 1 < from
          ? null
          : recent.filter((x) => x.n > n).flatMap((x) => x.told.filter((m) => m.ws === ws)),
  };
}
// ---- Files that every server can use, such as the businesses of a city ----
const LARGEST = 14 * 2 ** 20;
export async function keepFile(name: string, data: Buffer) {
  if (!sharing() || data.length > LARGEST) return;
  await P.base.collection<Doc>('files').replaceOne({ _id: name }, { at: new Date(), data }, { upsert: true });
}
export async function keptFile(name: string): Promise<{ at: number; data: Buffer } | null> {
  if (!sharing()) return null;
  const d = await P.base.collection<Doc>('files').findOne({ _id: name }, { promoteBuffers: true });
  return d && { at: d.at.getTime(), data: d.data };
}
