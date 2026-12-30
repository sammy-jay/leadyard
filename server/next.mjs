// Starts Next.js with the settings from .env. Next reads that file too, but it changes values that contain a "$",
// such as passwords, and it reads PORT too late.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { demoEnv } from './demoenv.mjs';

if (existsSync('.env')) process.loadEnvFile('.env');
// On Vercel the sample for the landing page is made now, because servers there cannot start a program of their own.
if (process.env.VERCEL && process.argv[2] === 'build') {
  mkdirSync('.demo', { recursive: true });
  writeFileSync('.demo/demo.json', execFileSync(process.execPath, ['server/demo.ts'], { env: demoEnv, maxBuffer: 2e7 }));
}
createRequire(import.meta.url)('next/dist/bin/next');
