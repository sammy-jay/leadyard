// Hands requests to the API. It runs in server/boot.ts, once, so every address works on the same data.
import { after } from 'next/server';
import type { Running } from './boot.ts';

const shared = globalThis as { leadyard?: Running; leadyardStarts?: Promise<void> };
/** Vercel starts a server when somebody asks for something. Anywhere else instrumentation.ts has done this already. */
async function start() {
  try {
    await (shared.leadyardStarts ||= import('./boot.ts').then((b) => b.boot()));
  } catch (e) {
    shared.leadyardStarts = undefined; // The next request tries again.
    throw e;
  }
}
/** Next.js wraps the request in an object that cannot be copied, and the size limit copies one that comes without a length. */
const plain = (r: Request) =>
  new Request(r.url, { method: r.method, headers: r.headers, body: r.body, signal: r.signal, duplex: 'half' } as RequestInit);

const answer = async (req: Request): Promise<Response> => {
  let why = 'Leadyard is starting. Try again in a moment.';
  if (!shared.leadyard && (process.env.ON_VERCEL || process.env.VERCEL))
    await start().catch((e: Error) => {
      console.error('Leadyard did not start:', e.message);
      // Only what we wrote ourselves is shown. The rest is for the log.
      why = /^(Set|MongoDB|Several|Another) /.test(e.message)
        ? e.message.split(' It said:')[0]
        : 'Leadyard could not start. The reason is in the Vercel log.';
    });
  const running = shared.leadyard;
  if (!running) return Response.json({ error: why }, { status: 503 });
  const res = await running.fetch(plain(req));
  if (running.rest) after(running.rest);
  return res;
};
export { answer as DELETE, answer as GET, answer as OPTIONS, answer as PATCH, answer as POST, answer as PUT };
