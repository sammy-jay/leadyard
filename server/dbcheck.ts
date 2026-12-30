// npm run db:check : says which database is used and what is in it. It only reads.
import { MongoClient } from 'mongodb';
import { env } from './env.ts';
import { dbName } from './site.ts';

if (!env.mongo || env.mongo === 'off') {
  console.log('MONGODB_URI is empty, so Leadyard uses its own MongoDB on this computer, in data/mongo.');
  process.exit(0);
}
const c = new MongoClient(env.mongo, { serverSelectionTimeoutMS: 10000 });
try {
  await c.connect();
  const db = c.db(dbName(env.mongo)),
    n = (t: string) => db.collection(t).countDocuments(),
    lock = await db
      .collection<{ _id: string; owner: string | null; host: string; beat: Date }>('server_lock')
      .findOne({ _id: 'server' }),
    fresh = lock?.owner && Date.now() - +lock.beat < 30000;
  console.log(`Connected to MongoDB${/mongodb\.net/.test(env.mongo) ? ' Atlas' : ''}, database "${db.databaseName}".`);
  console.log(
    `It holds ${await n('users')} accounts, ${await n('workspaces')} workspaces, ${await n('leads')} saved leads and ${await n('autos')} automations.`,
  );
  console.log(fresh ? `A Leadyard server is using it now (on ${lock!.host}).` : 'No Leadyard server is using it right now.');
} catch (e) {
  console.log('Not connected. ' + (e as Error).message);
  console.log('Check MONGODB_URI in .env. With Atlas, also check "Network Access" and the password of the database user.');
  process.exitCode = 1;
} finally {
  await c.close();
}
