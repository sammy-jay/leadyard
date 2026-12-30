// The made-up workspace that the landing page shows.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { Hono } from 'hono';
import { VERCEL } from './env.ts';
import { demoEnv } from './demoenv.mjs';

let demo: { at: number; data: Promise<string> } | null = null;
/** On Vercel it was made with the build. Its times are moved along, so it never looks old. */
let made = '';
function early() {
  const f = '.demo/demo.json';
  made ||= fs.readFileSync(/* turbopackIgnore: true */ f, 'utf8');
  const past = Date.now() - JSON.parse(made).made;
  return JSON.stringify(JSON.parse(made, (_, v) => (typeof v === 'number' && v > 1.5e12 && v < 2.5e12 ? v + past : v)));
}
/** Built by a separate process and kept for an hour, so its dates stay recent. */
function build() {
  const old = demo;
  if (old && old.at > Date.now() - 36e5) return old.data;
  const data = new Promise<string>((ok, no) =>
    execFile(
      process.execPath,
      ['server/demo.ts'],
      {
        env: demoEnv,
        maxBuffer: 2e7,
        timeout: 3e4,
      },
      (e, out) => (e ? no(e) : ok(out)),
    ),
  );
  demo = { at: Date.now(), data };
  data.catch((e) => {
    console.error('Demo:', e);
    demo = old;
  });
  return data;
}
export const web = new Hono();
web.get('/api/demo', async (c) =>
  c.body(VERCEL ? early() : await build(), 200, {
    'content-type': 'application/json',
    'cache-control': 'public, max-age=600',
  }),
);
