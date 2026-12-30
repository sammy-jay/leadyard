// Runs once when the server starts, before the first request: opens the database and starts the background work.
export async function register() {
  // On Vercel the first request does this: see server/handler.ts.
  if (process.env.ON_VERCEL || process.env.VERCEL) return;
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build') return;
  const { boot } = await import('./server/boot.ts');
  await boot();
}
