// Import this first. Each test file runs in its own process, on its own empty in-memory database.
import './clean.ts';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.MONGODB_URI = 'off';
process.env.LEADYARD_SAMPLE = 'on';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'leadyard-test-'));
process.env.APP_SECRET = 'test-secret';
process.env.AI = 'off';
process.env.OPENSTREETMAP = 'off';
process.env.OVERTURE_MAPS = 'off';
process.env.ALLOW_PRIVATE_URLS = 'on';
process.env.TEST_MODE = 'on';
process.env.ADMIN_EMAILS = 'boss@test.example, second@test.example';
process.env.SMTP_URL = '';
process.env.SMTP_HOST = '';
process.on('exit', () => fs.rmSync(process.env.DATA_DIR!, { recursive: true, force: true }));
