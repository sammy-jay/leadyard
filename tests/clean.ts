// Keeps the keys in your own .env away from the tests, so they can never reach a real service or a real customer.
import fs from 'node:fs';
import { parseEnv } from 'node:util';
if (fs.existsSync('.env')) for (const k of Object.keys(parseEnv(fs.readFileSync('.env', 'utf8')))) process.env[k] = '';
