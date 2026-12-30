// Every address the server answers, without the web page itself.
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { PROD } from './env.ts';
import './alerts.ts';
import { auth } from './auth.ts';
import { app as api } from './routes.ts';
import { pub } from './public.ts';
import { support } from './support.ts';
import { admin } from './admin.ts';
import { web } from './web.ts';
import { CannotSend } from './channels.ts';
import { NoCredits } from './workspace.ts';
import { down, saved } from './store.ts';

export const app = new Hono();
app.use(bodyLimit({ maxSize: 4 * 1024 * 1024 }));
app.use(async (c, next) => {
  await next();
  c.header('x-content-type-options', 'nosniff');
  c.header('referrer-policy', 'strict-origin-when-cross-origin'); // The website form is made to be shown inside other sites. Nothing else is.
  const form = c.req.path.startsWith('/f/');
  if (!form) c.header('x-frame-options', 'DENY');
  if (PROD)
    c.header(
      'content-security-policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors " + (form ? '*' : "'none'"),
    );
});
const LATE = 'Leadyard cannot save right now. Wait a minute, then try again.';
/** Addresses that change something although they are opened like a page. */
const ACTS = /^\/(u|pay|auth)\//;
app.use(async (c, next) => {
  const changes = !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) || ACTS.test(c.req.path);
  if (changes && down()) return c.json({ error: LATE }, 503);
  await next();
  if (changes && !(await saved())) c.res = c.json({ error: LATE }, 503);
});
/** Opened by Vercel once a day, and by any service that opens an address every minute. handler.ts then does what is due. */
app.get('/api/cron', (c) => c.json({ ok: true }));
app.get('/healthz', (c) => c.json({ ok: !down(), database: down() ? 'unreachable' : 'connected' }, down() ? 503 : 200));
app.route('/', auth);
app.route('/', support);
app.route('/', admin);
app.route('/', web);
app.route('/', api);
app.route('/', pub);
app.onError((e, c) => {
  if (e instanceof HTTPException) return c.json({ error: e.message }, e.status);
  if (e instanceof NoCredits) return c.json({ error: e.message, need: e.need }, 402);
  if (e instanceof CannotSend) return c.json({ error: e.message + '.', kind: e.kind }, 400);
  console.error(e);
  return c.json(
    {
      error:
        e instanceof Error && !/SQLITE|Cannot read|undefined/.test(e.message) ? e.message : 'Something went wrong. Try again.',
    },
    500,
  );
});
app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404));
app.all('/v1/*', (c) => c.json({ error: 'Not found' }, 404));
