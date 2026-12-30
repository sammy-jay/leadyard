// Starts the built app the way "npm start" does, on its own port and its own data. Run "npm run build" first.
import './clean.ts';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';

export function launch(port: number, env: Record<string, string>) {
  const kid: ChildProcess = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(port)], {
      env: {
        ...process.env,
        NODE_ENV: 'production',
        APP_URL: 'http://localhost:' + port,
        APP_SECRET: 'browser-test',
        OPENSTREETMAP: 'off',
        OVERTURE_MAPS: 'off',
        AI: 'off',
        ...env,
      } as NodeJS.ProcessEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
    s = {
      kid,
      url: 'http://localhost:' + port,
      log: '',
      up: false,
      get over() {
        return kid.exitCode !== null || kid.signalCode !== null;
      },
      /** Resolves when it answers. */
      ready: async (ms = 60000) => {
        for (const end = Date.now() + ms; Date.now() < end && !s.over; await new Promise((r) => setTimeout(r, 100)))
          if ((await fetch(s.url + '/healthz').catch(() => null))?.ok) return ((s.up = true), s);
        throw new Error('The server did not start. ' + s.log);
      },
      /** Pulls the plug. */
      stop: async () => {
        if (s.over) return;
        const gone = new Promise((r) => kid.once('exit', r));
        kid.kill('SIGKILL');
        await gone;
      },
    };
  for (const x of [kid.stdout!, kid.stderr!]) x.on('data', (d) => (s.log += d));
  return s;
}
