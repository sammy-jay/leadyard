// Starts everything behind the pages: the database, the API and the background work. Next.js calls it through instrumentation.ts.
import { subscribe } from 'node:diagnostics_channel';
import { watch } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { app } from './app.ts';
import { PROD, env, missing } from './env.ts';
import { start } from './jobs.ts';
import { mailProblem, mailReady, sender } from './mail.ts';
import { closeStore, onOutside, openStore } from './store.ts';
import { SLICES } from './slices.ts';
import { emit } from './workspace.ts';
import { all } from './db.ts';

export interface Running {
  fetch: (req: Request) => Response | Promise<Response>;
  close: () => Promise<void>;
}
/** Kept outside the modules, because Next.js may load a module more than once. */
const shared = globalThis as { leadyard?: Running; leadyardHears?: boolean };
/** Who is really on the other end. Overwrites whatever a visitor put there, so limits cannot be dodged. */
const FROM = 'x-leadyard-from';

export async function boot() {
  // While developing, a changed file starts a new copy. The old one has to let go of the database first.
  await shared.leadyard?.close();
  shared.leadyard = undefined;
  try {
    await openStore();
  } catch (e) {
    console.error('\n' + (e as Error).message + '\n');
    await closeStore();
    process.exit(1);
  }
  // An edit made in MongoDB itself shows up on open screens right away.
  onOutside((table, row) => {
    const L =
      table === 'workspaces'
        ? [row.id]
        : table === 'users'
          ? all('SELECT ws FROM members WHERE user=?', row.id).map((m) => m.ws)
          : [row.ws];
    for (const ws of L) if (ws) emit(ws, [...Object.keys(SLICES), 'catalog']);
  });
  if (env.sampleLeads) (await import('./samples.ts')).samples();
  if (!shared.leadyardHears) {
    shared.leadyardHears = true;
    subscribe('http.server.request.start', (m) => {
      const { headers, socket } = (m as { request: IncomingMessage }).request;
      headers[FROM] = socket.remoteAddress || '';
    });
  }
  const stop = start();
  shared.leadyard = {
    fetch: (req) => app.fetch(req, { from: req.headers.get(FROM) || '' }),
    close: async () => {
      stop();
      await closeStore();
    },
  };
  if (PROD) for (const m of missing()) console.warn('Not set: ' + m);
  if (mailReady)
    void mailProblem().then((bad) =>
      bad ? console.error('Email: ' + bad) : console.log('Email: ready, sending as ' + sender()),
    );
  // Next.js waits for open pages to go away before it stops, and they never do. This saves everything and leaves.
  let leaving = false;
  const quit = async () => {
    if (leaving) return;
    leaving = true;
    await shared.leadyard?.close();
    process.exit(0);
  };
  // Next.js reloads pages by itself, but not this side. Leaving with 77 asks "next dev" to start it again.
  if (!PROD) {
    let soon: NodeJS.Timeout;
    for (const dir of ['server', 'shared'])
      watch(dir, { recursive: true }, () => {
        clearTimeout(soon);
        soon = setTimeout(async () => {
          console.log('Server code changed. Starting again…');
          await shared.leadyard?.close();
          process.exit(77);
        }, 300);
      });
  }
  for (const s of ['SIGINT', 'SIGTERM'] as const) {
    process.removeAllListeners(s);
    process.on(s, quit);
  }
}
