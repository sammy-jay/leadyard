// Prints everything the app shows for the demo workspace, as JSON. The landing page runs the real app on this copy.
// It runs as its own process on an empty in-memory database, so it can never touch or reveal a customer's data.
import { get } from './db.ts';
import './alerts.ts';
import { env } from './env.ts';
import { seedDemo } from './seed.ts';
import { catalog, slices } from './slices.ts';
import { SAMPLE } from './sample.ts';

const ws = await seedDemo(),
  me = get("SELECT u.* FROM members m JOIN users u ON u.id=m.user WHERE m.ws=? AND m.role='Owner'", ws)!,
  s = slices(ws, me);
// What the visitor "pays" to see. These people are made up, so their details can be in the page.
const hidden = Object.fromEntries(
  Object.values(SAMPLE)
    .flat()
    .map((r) => [r.id, [r.email || '', r.phone || '']]),
);
process.stdout.write(
  JSON.stringify({
    made: Date.now(),
    ...s,
    server: {
      ...s.server,
      url: env.url,
      ai: false,
      testMode: true,
      canBuy: true,
      google: false,
      sources: {},
      formUrl: env.url + '/f/example',
    },
    catalog: catalog(ws),
    hidden,
  }),
);
