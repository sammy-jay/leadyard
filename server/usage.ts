// Counts the AI tokens that each workspace uses, so the admin pages can show what a customer costs.
import { AsyncLocalStorage } from 'node:async_hooks';
import { clock, run } from './db.ts';

const current = new AsyncLocalStorage<string>();
/** Everything that happens inside fn is done for this workspace. */
export const working = <T>(ws: string, fn: () => T): T => current.run(ws, fn);
export const workingFor = () => current.getStore();

interface Usage {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}
/** Adds one answer from the model to today's count. */
export function countAi(u: Usage) {
  const ws = workingFor();
  if (!ws) return;
  run(
    `INSERT INTO ai_use(ws,at,calls,tin,tout) SELECT id,?,1,?,? FROM workspaces WHERE id=?
     ON CONFLICT(ws,at) DO UPDATE SET calls=calls+1, tin=tin+excluded.tin, tout=tout+excluded.tout`,
    Math.floor(clock.now() / 864e5) * 864e5,
    (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0),
    u.output_tokens || 0,
    ws,
  );
}
