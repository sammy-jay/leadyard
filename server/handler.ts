// Hands requests to the API. It runs in server/boot.ts, once, so every address works on the same data.
import type { Running } from './boot.ts';

const answer = async (req: Request): Promise<Response> => {
  const running = (globalThis as { leadyard?: Running }).leadyard;
  return running ? running.fetch(req) : Response.json({ error: 'Leadyard is starting. Try again in a moment.' }, { status: 503 });
};
export { answer as DELETE, answer as GET, answer as OPTIONS, answer as PATCH, answer as POST, answer as PUT };
