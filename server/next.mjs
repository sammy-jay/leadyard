// Starts Next.js with the settings from .env. Next reads that file too, but it changes values that contain a "$",
// such as passwords, and it reads PORT too late.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

if (existsSync('.env')) process.loadEnvFile('.env');
createRequire(import.meta.url)('next/dist/bin/next');
