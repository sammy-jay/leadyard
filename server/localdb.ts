// A private MongoDB on this computer, for when MONGODB_URI is empty. It listens to this computer only.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { MongoClient } from 'mongodb';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function localMongo(dir: string, port: number) {
  const uri = `mongodb://127.0.0.1:${port}/leadyard?directConnection=true`,
    open = async (ms: number) => {
      const c = new MongoClient(uri, { serverSelectionTimeoutMS: ms });
      try {
        return await c.connect();
      } catch (e) {
        await c.close();
        throw e;
      }
    };
  fs.mkdirSync(dir, { recursive: true });
  let c = await open(600).catch(() => null);
  if (c) {
    // Still there from last time, or somebody else's.
    const its = (await c.db('admin').command({ getCmdLineOpts: 1 })).parsed?.storage?.dbPath;
    if (!its || path.resolve(its) !== path.resolve(dir)) {
      await c.close();
      throw new Error(
        `Port ${port} is used by another MongoDB. Set LOCAL_MONGO_PORT in .env to a free port, or set MONGODB_URI.`,
      );
    }
  } else {
    const { MongoBinary } = await import('mongodb-memory-server-core');
    console.log('Starting MongoDB on this computer. The first time, it is downloaded, which can take a few minutes…');
    const bin = await MongoBinary.getPath();
    spawn(
      bin,
      [
        ...['--dbpath', dir, '--port', String(port), '--bind_ip', '127.0.0.1', '--replSet', 'leadyard'],
        ...['--wiredTigerCacheSizeGB', '0.25', '--logpath', path.join(dir, 'mongod.log')],
      ],
      { detached: true, stdio: 'ignore', windowsHide: true },
    ).unref();
    for (let i = 0; !c && i < 40; i++) c = await open(700).catch(() => null);
    if (!c) throw new Error('MongoDB did not start. The reason is in ' + path.join(dir, 'mongod.log'));
  }
  const admin = c.db('admin');
  await admin.command({ replSetInitiate: { _id: 'leadyard', members: [{ _id: 0, host: '127.0.0.1:' + port }] } }).catch((e) => {
    if (e.codeName !== 'AlreadyInitialized') throw e;
  });
  for (let i = 0; i < 100 && !(await admin.command({ hello: 1 })).isWritablePrimary; i++) await sleep(150);
  await c.close();
  return {
    uri,
    stop: async () => {
      const x = await open(2000).catch(() => null);
      await x
        ?.db('admin')
        .command({ shutdown: 1 })
        .catch(() => {});
      await x?.close().catch(() => {});
    },
  };
}
