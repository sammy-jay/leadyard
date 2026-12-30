// Keeps everything in MongoDB. The server works on a copy in memory (db.ts), loads it when it starts, and writes every
// change back in the order it was made. A request that changes something is answered only after MongoDB has the change.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MongoClient } from 'mongodb';
import type { ChangeStream, ChangeStreamDocument, ClientBulkWriteModel, ClientSession, Collection, Db, Document } from 'mongodb';
import { all, db, get, onWrite, run, TABLES, tx, watchWrites } from './db.ts';
import type { Table } from './db.ts';
import { DATA_DIR, VERCEL, env } from './env.ts';
import { dbName } from './site.ts';
import { closeShared, openShared } from './share.ts';
import type { Op } from './share.ts';
import { sharing } from './turns.ts';

type Doc = any;
type Row = Record<string, any>;

// ---- How a row looks as a document ----
/** Columns that hold JSON text here and real objects in MongoDB. */
const NESTED: Record<string, string[]> = {
  workspaces: ['settings'],
  prospects: ['data'],
  autos: ['nodes', 'edges', 'rules'],
  runs: ['vars'],
  searches: ['f'],
  finds: ['asked', 'ids'],
};
/** Columns that hold a time in milliseconds here and a date in MongoDB. */
const TIMES = new Set(
  'at created updated touched started wake exp seen last_in sig_at checked due done used tick_at plan_until next_at blocked paused admin'.split(
    ' ',
  ),
);
const joined = (t: Table, r: Row) => (t.key.length > 1 ? t.key.map((k) => r[k]).join('|') : r[t.key[0]]);
export function toDoc(t: Table, r: Row): Doc {
  const d: Doc = { _id: joined(t, r) };
  if (!t.numbered) d._n = r._n;
  for (const c of t.cols) {
    if (t.key.length === 1 && c === t.key[0]) continue;
    const v = r[c];
    d[c] =
      typeof v === 'string' && NESTED[t.name]?.includes(c)
        ? JSON.parse(v)
        : typeof v === 'number' && v > 1e11 && TIMES.has(c)
          ? new Date(v)
          : v;
  }
  return d;
}
/** Leaves out columns the document does not have, so they get their default. */
export function toRow(t: Table, d: Doc): Row {
  const r: Row = t.numbered ? {} : { rowid: d._n };
  for (const c of t.cols) {
    const v = t.key.length === 1 && c === t.key[0] ? d._id : d[c];
    if (v === undefined) continue;
    r[c] = v instanceof Date ? v.getTime() : v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
  }
  return r;
}

// ---- Connection ----
class Lost extends Error {}
let client: MongoClient | null = null,
  base: Db,
  lock: Collection<any>,
  whole = false,
  quick = false,
  stopLocal: (() => Promise<void>) | null = null,
  stream: ChangeStream | undefined,
  beat: ReturnType<typeof setInterval> | undefined;
const me = { owner: crypto.randomUUID(), host: os.hostname(), pid: process.pid },
  sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};
let taken = false;
/** Two servers working on their own copies would undo each other's changes, so only one may hold the database. */
async function takeLock() {
  await lock.updateOne({ _id: 'server' }, { $setOnInsert: { owner: null } }, { upsert: true });
  for (let i = 0; ; i++) {
    const now = await lock.findOne({ _id: 'server' }),
      ours = now?.host === me.host && now?.pid && !alive(now.pid);
    const r = await lock.updateOne(
      {
        _id: 'server',
        ...(ours
          ? { owner: now.owner }
          : {
              $or: [
                { owner: null },
                { $expr: { $lte: ['$beat', { $dateSubtract: { startDate: '$$NOW', unit: 'second', amount: 30 } }] } },
              ],
            }),
      },
      [{ $set: { ...me, turns: false, beat: '$$NOW' } }],
    );
    if (r.matchedCount) return void (taken = true);
    if (!i) console.log('Another Leadyard server is using this database. Waiting for it to stop…');
    if (i > 45)
      throw new Error(
        `Another Leadyard server (${now?.host}, process ${now?.pid}) is still using this database. Stop it first. Only one may run at a time.`,
      );
    await sleep(1000);
  }
}

// ---- Writing changes back ----
let wanted = 0,
  done = 0,
  busy = false,
  batch: { n: number; ops: Op[] } | null = null,
  failing = 0,
  closing = false,
  waiting: { n: number; ok: (v: boolean) => void }[] = [];

/** The newest state of everything that changed. Reads and clears in one go, so it is always consistent. */
function take(): { n: number; ops: Op[] } {
  const ops = all('SELECT DISTINCT t,k FROM _dirty').map(({ t, k }): Op => {
    const table = TABLES.get(t)!,
      key = JSON.parse(k),
      r = get(
        `SELECT ${table.numbered ? '' : 'rowid AS _n,'}* FROM ${t} WHERE ${table.key.map((c) => c + '=?').join(' AND ')}`,
        ...key,
      );
    return { table: t, id: key.length > 1 ? key.join('|') : key[0], doc: r ? toDoc(table, r) : null };
  });
  db.exec('DELETE FROM _dirty');
  return { n: wanted, ops };
}
async function put(ops: Op[], session?: ClientSession) {
  if (quick && ops.length)
    await client!.bulkWrite(
      ops.map((o): ClientBulkWriteModel<Record<string, Document>> =>
        o.doc
          ? {
              name: 'replaceOne',
              namespace: base.databaseName + '.' + o.table,
              filter: { _id: o.id },
              replacement: o.doc,
              upsert: true,
            }
          : { name: 'deleteOne', namespace: base.databaseName + '.' + o.table, filter: { _id: o.id } },
      ),
      { session, ordered: false },
    );
  else
    for (const [table, L] of Map.groupBy(ops, (o) => o.table))
      await base.collection<Doc>(table).bulkWrite(
        L.map((o) =>
          o.doc
            ? { replaceOne: { filter: { _id: o.id }, replacement: o.doc, upsert: true } }
            : { deleteOne: { filter: { _id: o.id } } },
        ),
        { session, ordered: false },
      );
}
async function write(ops: Op[]) {
  const session = whole ? client!.startSession() : undefined,
    mine = { _id: 'server', owner: me.owner };
  try {
    session?.startTransaction();
    // The number tells servers that share this database to read everything again.
    const l = await lock.updateOne(
      mine,
      [{ $set: { beat: '$$NOW', n: { $add: [{ $ifNull: ['$n', 0] }, ops.length ? 1 : 0] } } }],
      {
        session,
      },
    );
    if (!l.matchedCount) throw new Lost('Another server took over this database.');
    await put(ops, session);
    await session?.commitTransaction();
  } catch (e) {
    if (session?.inTransaction()) await session.abortTransaction().catch(() => {});
    throw e;
  } finally {
    await session?.endSession().catch(() => {});
  }
}
/** Writes until nothing is left. A batch that fails is tried again as it is: writing it twice changes nothing. */
async function pump() {
  if (busy || !client) return;
  busy = true;
  while (batch || wanted > done) {
    batch ??= take();
    try {
      await write(batch.ops);
      done = batch.n;
      batch = null;
      if (failing) console.log('MongoDB is back. Everything is saved.');
      failing = 0;
      waiting = waiting.filter((w) => (w.n <= done ? (w.ok(true), false) : true));
    } catch (e) {
      if (e instanceof Lost) {
        console.error(e.message + ' This one stops now.');
        process.exit(1);
      }
      if (!failing) console.error('MongoDB cannot be reached. Changes are refused until it is back:', (e as Error).message);
      failing ||= Date.now();
      if (closing) break;
      await sleep(1500);
    }
  }
  busy = false;
}
/** True while MongoDB does not answer. Nothing new should be started then. */
export const down = () => failing > 0;
/** Waits until every change made so far is in MongoDB. False when that takes too long. */
export function saved(ms = 12000): Promise<boolean> {
  if (sharing() || !client || done >= wanted) return Promise.resolve(true);
  const n = wanted;
  return new Promise((ok) => {
    const t = setTimeout(() => ok(false), ms);
    waiting.push({
      n,
      ok: (v) => {
        clearTimeout(t);
        ok(v);
      },
    });
  });
}

// ---- Changes that somebody else makes in MongoDB ----
let outside: (table: string, row: Row) => void = () => {};
/** Called after a document was edited in MongoDB itself, for example on the Atlas website. */
export const onOutside = (f: typeof outside) => {
  outside = f;
};
function bringIn(c: ChangeStreamDocument) {
  // Our own changes are always transactions. Those are here already.
  if (!('documentKey' in c) || !('ns' in c) || (c as Doc).lsid) return;
  const t = TABLES.get((c.ns as { coll: string }).coll),
    _id = c.documentKey._id as any,
    doc: Doc = 'fullDocument' in c ? c.fullDocument : null;
  if (!t || (!doc && c.operationType !== 'delete')) return;
  const one = t.key.join("||'|'||") + '=?',
    now = get(`SELECT rowid AS _r,* FROM ${t.name} WHERE ${one}`, _id),
    key = now && JSON.stringify(t.key.map((k) => now[k]));
  // Changed here in the same moment, and on its way to MongoDB. The newer one wins.
  if (
    key &&
    (get('SELECT 1 FROM _dirty WHERE t=? AND k=?', t.name, key) || batch?.ops.some((o) => o.table === t.name && o.id === _id))
  )
    return;
  const r = doc && toRow(t, doc),
    set = r && t.cols.filter((k) => k in r && !t.key.includes(k));
  if (!now && !r) return;
  // Rows are numbered here. A new one gets its number now, and is written back with it.
  if (r && !t.numbered) delete r.rowid;
  tx(() => {
    const seen = get('SELECT COALESCE(MAX(rowid),0) n FROM _dirty')!.n;
    if (!r) run(`DELETE FROM ${t.name} WHERE ${one}`, _id);
    else if (now && set.length)
      run(
        `UPDATE ${t.name} SET ${set.map((k: string) => k + '=?').join(',')} WHERE ${one}`,
        ...set.map((k: string) => r[k]),
        _id,
      );
    else if (!now)
      run(
        `INSERT INTO ${t.name}(${Object.keys(r).join(',')}) VALUES(${Object.keys(r)
          .map(() => '?')
          .join(',')})`,
        ...(Object.values(r) as any[]),
      );
    // This row came from MongoDB, so it does not have to go back. What was removed along with it does.
    if (key) run('DELETE FROM _dirty WHERE rowid>? AND t=? AND k=?', seen, t.name, key);
  });
  outside(t.name, r ? { ...now, ...r } : now!);
}
function hear(startAtOperationTime?: Doc) {
  stream = base.watch([{ $match: { operationType: { $in: ['insert', 'update', 'replace', 'delete'] } } }], {
    fullDocument: 'updateLookup',
    ...(startAtOperationTime ? { startAtOperationTime } : {}),
  });
  stream.on('change', (c) => {
    try {
      bringIn(c);
    } catch (e) {
      console.error('An edit made in MongoDB could not be used:', (e as Error).message);
    }
  });
  stream.on('error', () => {
    void stream?.close().catch(() => {});
    if (!closing) setTimeout(() => !closing && client && hear(), 5000);
  });
}
/** Says where everything is kept, for the Settings page on your own computer. */
export const where = () =>
  client
    ? {
        name: base.databaseName,
        kind: !env.mongo ? 'MongoDB on this computer' : /mongodb\.net/.test(env.mongo) ? 'MongoDB Atlas' : 'your MongoDB',
        ok: !down(),
      }
    : null;

// ---- Start and stop ----
async function load() {
  db.exec('PRAGMA foreign_keys=OFF; BEGIN');
  let n = 0;
  for (const t of TABLES.values())
    for await (const d of base.collection<Doc>(t.name).find({}, { sort: t.numbered ? { _id: 1 } : { _n: 1 }, batchSize: 2000 })) {
      const r = toRow(t, d),
        k = Object.keys(r);
      db.prepare(`INSERT INTO ${t.name}(${k.join(',')}) VALUES(${k.map(() => '?').join(',')})`).run(...Object.values(r));
      n++;
    }
  db.exec('COMMIT; PRAGMA foreign_keys=ON');
  return n;
}
export async function openStore() {
  if (env.mongo === 'off') return;
  let uri = env.mongo;
  if (!uri && VERCEL)
    throw new Error('Set MONGODB_URI in the Vercel project, under Settings, Environment Variables. Then deploy again.');
  if (!uri) {
    const { localMongo } = await import('./localdb.ts');
    ({ uri, stop: stopLocal } = await localMongo(path.join(DATA_DIR, 'mongo'), env.mongoPort));
  }
  client = new MongoClient(uri, { appName: 'leadyard', serverSelectionTimeoutMS: 8000, socketTimeoutMS: 45000, maxPoolSize: 10 });
  try {
    await client.connect();
  } catch (e) {
    throw new Error(
      (VERCEL
        ? 'MongoDB cannot be reached. In Atlas, Network Access has to allow 0.0.0.0/0, because Vercel has no fixed address. Then check MONGODB_URI. It said: '
        : 'MongoDB cannot be reached. Check MONGODB_URI in .env, and with Atlas also "Network Access". It said: ') +
        (e as Error).message,
    );
  }
  base = client.db(dbName(uri));
  lock = base.collection<Doc>('server_lock');
  const hello = await base.command({ hello: 1 });
  whole = !!(hello.setName || hello.msg === 'isdbgrid');
  quick = hello.maxWireVersion >= 25;
  if (!whole)
    console.warn('This MongoDB is not a replica set, so a power cut can leave half a change behind. Atlas always is one.');
  if (env.shared || (whole && (await lock.findOne({ _id: 'server' }))?.shared)) {
    if (!whole) throw new Error('Several servers can only share a MongoDB that is a replica set. Atlas always is one.');
    watchWrites();
    await openShared({ client, base, lock, owner: me, take: () => take().ops, put, toRow });
    console.log(`MongoDB: connected, database "${base.databaseName}", shared with other servers`);
    return;
  }
  await takeLock();
  const since = (await base.command({ ping: 1 })).operationTime;
  const n = await load();
  watchWrites();
  if (whole) hear(since);
  onWrite(() => {
    wanted++;
    setImmediate(() => void pump());
  });
  beat = setInterval(() => {
    if (!busy) {
      wanted++;
      void pump();
    }
  }, 9000);
  if (!get('SELECT 1 FROM users') && fs.existsSync(path.join(DATA_DIR, 'leadyard.db'))) {
    const { bringOver } = await import('./legacy.ts');
    bringOver(path.join(DATA_DIR, 'leadyard.db'));
    if (!(await saved(120000))) throw new Error('The old data could not be copied to MongoDB. Nothing was lost: start again.');
  }
  console.log(`MongoDB: ${env.mongo ? 'connected' : 'running on this computer'}, database "${base.databaseName}", ${n} records`);
}
export async function closeStore() {
  if (!client) return;
  closing = true;
  clearInterval(beat);
  await stream?.close().catch(() => {});
  if (!(await saved(8000))) console.error('Some changes could not be saved, because MongoDB does not answer.');
  closeShared();
  if (taken) await lock.updateOne({ _id: 'server', owner: me.owner }, { $set: { owner: null } }).catch(() => {});
  await client.close().catch(() => {});
  client = null;
  await stopLocal?.();
}
