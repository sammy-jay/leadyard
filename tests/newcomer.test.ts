// A real customer on a real (local) MongoDB, without any made-up data. Run "npm run build" first.
import { launch } from './next.ts';
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';

const port = 4133,
  url = 'http://localhost:' + port,
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leadyard-new-'));
let srv: ReturnType<typeof launch>, b: Browser, mongo: { uri: string; stop: () => Promise<unknown> };
async function start() {
  srv = launch(port, { DATA_DIR: dir, MONGODB_URI: mongo.uri, APP_SECRET: 'new-test' });
  await srv.ready();
}
const stop = async () => srv?.stop();
before(async () => {
  process.env.DATA_DIR = dir;
  const { localMongo } = await import('../server/localdb.ts');
  mongo = await localMongo(path.join(dir, 'mongo'), 27133);
  await start();
  b = await chromium.launch({ channel: 'chrome' });
});
after(async () => {
  await b?.close();
  await stop();
  await mongo?.stop();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});
const btn = (p: Page, name: string | RegExp) => p.getByRole('button', { name }).first(),
  see = (p: Page, text: string | RegExp) => p.getByText(text).filter({ visible: true }).first().waitFor();

test('a new customer starts empty, brings a list, opens a deal, and finds it all after a restart', async () => {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }),
    errors: string[] = [];
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url + '/signup');
  await p.getByLabel('Work email').fill('info42@new.example');
  await p.getByLabel('Password').fill('password-1');
  await btn(p, 'Create account').click();
  await see(p, 'Check your email');
  const box = path.join(dir, 'outbox');
  await p
    .getByLabel('Code')
    .fill(fs.readFileSync(path.join(box, fs.readdirSync(box).sort().pop()!), 'utf8').match(/\b\d{6}\b/)![0]);
  await btn(p, 'Continue').click();
  assert.equal(await p.getByLabel('Your name').inputValue(), '', 'an address like info42@ is not a name');
  await p.getByLabel('Your name').fill('Ada Obi');
  await p.getByLabel('Business name').fill('Obi Web Studio');
  await btn(p, 'Continue').click();
  await btn(p, 'Continue').click();
  await see(p, /Pick at least one industry/);
  // On a slow connection, an old answer must not undo a newer choice.
  await p.route(/\/api\/app\/slices/, async (r) => {
    const old = await r.fetch();
    await new Promise((ok) => setTimeout(ok, 900));
    await r.fulfill({ response: old }).catch(() => {});
  });
  const asked = p.waitForRequest(/\/api\/app\/slices\?.*settings/);
  await p.getByLabel('What do you sell?').fill('booking pages');
  await asked;
  await btn(p, 'Hotels in Abuja').click();
  for (let i = 0; i < 12; i++) {
    await p.waitForTimeout(250);
    assert.equal(await p.getByRole('button', { name: 'Hotels', exact: true }).getAttribute('aria-pressed'), 'true');
  }
  await p.unroute(/\/api\/app\/slices/);
  await btn(p, 'Continue').click();
  await btn(p, 'Go to search').click();
  for (const [at, text] of [
    ['find', /not switched on yet|search is switched off/],
    ['home', 'Getting started'],
    ['signals', 'Save some leads first'],
    ['leads', 'Nobody saved yet'],
    ['automations', 'Start with one that works'],
    ['inbox', 'Connect where you talk to people'],
    ['tasks', 'Nothing to do yet'],
    ['deals', 'No deals yet'],
    ['reports', 'Your numbers start with the first message'],
    ['credits', /Paying in .* is not open yet/],
  ] as [string, string | RegExp][]) {
    await p.goto(url + '/' + at);
    await see(p, text);
    const all = await p.locator('body').innerText();
    assert.doesNotMatch(all, /\.example\b(?!.*new\.example)|\[PRICE\]|undefined|NaN|test mode/i, at);
  }
  await p.goto(url + '/enrich');
  assert.equal(await btn(p, 'Check for free').isDisabled(), true);
  await p
    .getByLabel(/^Paste names/)
    .fill(
      'Full name;Work email;Mobile;Company\nTolu Ade;TOLU@shop.example;0803 000 0000;"Ade; Foods"\nBisi Were;bisi@were.example;;Were Ltd',
    );
  await btn(p, /^Check 3 rows/).click();
  await btn(p, 'Save 2 leads').click();
  await p.waitForURL(/leads/);
  await btn(p, 'Tolu Ade').click();
  await btn(p, 'Open full details').click();
  await see(p, 'tolu@shop.example');
  await see(p, '0803 000 0000');
  await p.goto(url + '/deals');
  await btn(p, 'New deal').click();
  await p.getByLabel('Who is it with?').fill('tolu ade');
  await p.getByLabel(/^What is it worth/).fill('250,000');
  await btn(p, 'Add deal').click();
  await see(p, '₦250,000');
  await btn(p, 'New deal').click();
  await p.getByLabel('Who is it with?').fill('Tolu Ade');
  await btn(p, 'Add deal').click();
  await see(p, /already an open deal/);
  await stop();
  await start();
  await p.goto(url + '/deals');
  await see(p, 'Tolu Ade');
  await see(p, '₦250,000');
  await p.goto(url + '/credits');
  assert.match(await p.locator('main').innerText(), /Credits left\s+200/, 'own contacts are free');
  assert.deepEqual(errors, []);
});
