// The made-up workspace that the landing page shows.
import { execFile } from 'node:child_process';
import { Hono } from 'hono';

let demo: { at: number; data: Promise<string> } | null = null;
/** Built by a separate process and kept for an hour, so its dates stay recent. */
function build() {
  const old = demo;
  if (old && old.at > Date.now() - 36e5) return old.data;
  const data = new Promise<string>((ok, no) =>
    execFile(
      process.execPath,
      ['server/demo.ts'],
      {
        env: {
          ...process.env,
          MONGODB_URI: 'off',
          LEADYARD_SAMPLE: 'on',
          AI: 'off',
          SMTP_URL: '',
          SMTP_HOST: '',
          APP_SECRET: 'demo',
          NODE_ENV: 'test',
        },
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
  c.body(await build(), 200, {
    'content-type': 'application/json',
    'cache-control': 'public, max-age=600',
  }),
);
