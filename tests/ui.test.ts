// Uses the built app in a real Chrome, the way a customer would. Run "npm run build" first.
import { launch } from './next.ts';
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';

const port = 4131,
  url = 'http://localhost:' + port,
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leadyard-ui-'));
let srv: ReturnType<typeof launch>, b: Browser;
before(async () => {
  process.env.APP_SECRET = 'ui-test';
  const { totp } = await import('../server/crypto.ts');
  code = totp;
  srv = launch(port, {
    DATA_DIR: dir,
    MONGODB_URI: 'off',
    LEADYARD_SAMPLE: 'on',
    APP_SECRET: 'ui-test',
    TEST_MODE: 'on',
    ADMIN_EMAILS: 'boss@ui.example',
  });
  await srv.ready();
  b = await chromium.launch({ channel: 'chrome' });
});
after(async () => {
  await b?.close();
  await srv?.stop();
  fs.rmSync(dir, { recursive: true, force: true });
});
let code: (secret: string) => string;

const btn = (p: Page, name: string | RegExp, exact = false) => p.getByRole('button', { name, exact }).first();
const see = (p: Page, text: string | RegExp) => p.getByText(text).filter({ visible: true }).first().waitFor();
const menu = (p: Page, name: string) => btn(p, new RegExp('^' + name)).click();
/** Opens a page that fails its test on any script error, and says what was on screen when something is missing. */
async function visit(name: string, run: (p: Page) => Promise<void>, size = { width: 1440, height: 900 }) {
  const c = await b.newContext({ viewport: size, reducedMotion: 'reduce', acceptDownloads: true }),
    p = await c.newPage(),
    errors: string[] = [];
  p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => errors.push(e.message));
  try {
    await run(p);
  } catch (e) {
    const seen = await p
      .locator('body')
      .innerText()
      .catch(() => '');
    if (process.env.UI_SHOTS) await p.screenshot({ path: path.join(process.env.UI_SHOTS, name + '.png') }).catch(() => {});
    throw new Error(
      (e as Error).message.split('\n').slice(0, 4).join(' ') +
        (errors.length ? '\nPage errors: ' + errors.join(' | ') : '') +
        '\nOn screen: ' +
        seen.replace(/\s+/g, ' ').slice(0, 900),
    );
  } finally {
    await c.close();
  }
  assert.deepEqual(errors, []);
}
/** The newest text sent to an address. Without an email server, Leadyard writes them to a folder. */
const mail = (to: string) => {
  const box = path.join(dir, 'outbox');
  return fs
    .readdirSync(box)
    .sort()
    .map((f) => fs.readFileSync(path.join(box, f), 'utf8'))
    .filter((t) => t.startsWith('To: ' + to + '\n'))
    .pop()!;
};
async function confirmMail(p: Page, email: string) {
  await see(p, 'Check your email');
  await p.getByLabel('Code').fill(mail(email).match(/\b\d{6}\b/)![0]);
  await btn(p, 'Continue').click();
}
async function signUp(p: Page, email: string, goal: RegExp) {
  await p.goto(url + '/signup');
  await p.getByLabel('Work email').fill(email);
  await p.getByLabel('Password').fill('password-1');
  await btn(p, 'Create account').click();
  await confirmMail(p, email);
  await setUp(p, goal);
}
async function setUp(p: Page, goal: RegExp) {
  await btn(p, 'Continue').click();
  await see(p, /first\.$/);
  await p.getByLabel('Your name').fill('Ada Obi');
  await p.getByLabel('Business name').fill('Obi Web Studio');
  await btn(p, goal).click();
  await btn(p, 'Continue').click();
  await p.getByLabel('What do you sell?').fill('websites and booking pages');
  await btn(p, 'Restaurants in Lagos with no website').click();
  assert.equal(await btn(p, 'Restaurants', true).getAttribute('aria-pressed'), 'true');
  await btn(p, 'Continue').click();
}
/** Setting up ends at an empty search page. Nothing is listed before the customer looks for it. */
async function toSearch(p: Page, words?: string) {
  await btn(p, 'Go to search').click();
  await p.waitForURL(/find/);
  await see(p, /Your results appear here/);
  assert.equal(await p.locator('tbody .k').count(), 0, 'no leads before the first search');
  if (words) await search(p, words);
}
async function search(p: Page, words: string) {
  await p.getByLabel('Describe who you are looking for').fill(words);
  await p.getByRole('search').getByRole('button', { name: 'Search' }).click();
  await p.locator('tbody .k').first().waitFor();
}
/** What must be true after everything has been saved and the page is opened again. */
const reload = async (p: Page) => {
  await p.waitForTimeout(900);
  await p.reload();
};

test('in the browser', { concurrency: 4 }, async (t) => {
  await Promise.all([
    t.test('find leads, pay for an email, save and follow them', () =>
      visit('find', async (p) => {
        await signUp(p, 'find@ui.example', /^Find new leads/);
        await toSearch(p, 'Beauty accounts on TikTok');
        await search(p, 'Founders in fintech');
        await btn(p, /^Show email for/).click();
        await see(p, /1 credit used, 199 left/);
        const pick = p.getByLabel(/^Pick (?!everyone)/);
        const names = [await pick.nth(0).getAttribute('aria-label'), await pick.nth(1).getAttribute('aria-label')].map((x) =>
          x!.replace('Pick ', ''),
        );
        await pick.nth(0).check();
        await pick.nth(1).check();
        await btn(p, 'Save to list').click();
        await p.getByLabel('List name').fill('Fintech founders');
        await p.locator('form button[type=submit]').filter({ hasText: /^Save/ }).click();
        await see(p, '2 leads saved to Fintech founders');
        await menu(p, 'My leads');
        await p.getByLabel('Status of ' + names[0]).selectOption('Meeting');
        await btn(p, names[0], true).click();
        await p.locator('textarea').filter({ visible: true }).first().fill('Met them in Yaba');
        await reload(p);
        assert.equal(await p.getByLabel('Status of ' + names[0]).inputValue(), 'Meeting');
        await btn(p, names[0], true).click();
        assert.equal(await p.locator('textarea').filter({ visible: true }).first().inputValue(), 'Met them in Yaba');
        await p.getByLabel('Status of ' + names[1]).waitFor();
      }),
    ),
    t.test('build an automation, turn it on, and answer a customer', () =>
      visit('auto', async (p) => {
        await signUp(p, 'auto@ui.example', /^Automate my follow-up/);
        await btn(p, 'Build my first automation').click();
        await p.waitForURL(/automations\/a_/);
        await menu(p, 'Automations');
        await p.getByLabel('Describe an automation').fill('When someone messages me on TikTok, reply on TikTok, then add a deal');
        await btn(p, 'Build it for me').click();
        await see(p, /^Built \d blocks/);
        const at = p.url();
        await reload(p);
        assert.equal(p.url(), at);
        await p.goto(url + '/settings/conn');
        const row = p.getByText('TikTok Business', { exact: true }).locator('xpath=../..');
        await row.getByRole('button', { name: 'Connect' }).click();
        await btn(p, 'Use test mode').click();
        await see(p, /TikTok Business is in test mode/);
        await p.goto(at);
        await btn(p, /^Turn (it )?on/i).click();
        await p.waitForTimeout(600);
        await p.goto(url + '/settings/conn');
        await btn(p, 'Try it').click();
        const d = p.getByRole('dialog');
        await d.getByLabel('Who is writing').fill('@ada.bakes');
        await d.getByRole('button', { name: 'Send' }).click();
        await see(p, /Message received|replied on TikTok/);
        await menu(p, 'Inbox');
        await btn(p, /@ada\.bakes/).click();
        await p.getByLabel('Your reply').fill('It is 20,000 a month.');
        await btn(p, 'Send on TikTok').click();
        await p.locator('text=It is 20,000 a month.').first().waitFor();
        await btn(p, 'Add task').click();
        await p.waitForTimeout(400);
        await menu(p, 'Deals');
        await see(p, '@ada.bakes');
        await btn(p, 'No value yet').click();
        await p.getByRole('dialog').locator('input').fill('250000');
        await p.getByRole('dialog').locator('button[type=submit]').click();
        await see(p, '₦250,000');
        await btn(p, 'Move to meeting').click();
        await reload(p);
        await btn(p, 'Move to proposal').waitFor();
        await menu(p, 'To do');
        await see(p, '@ada.bakes');
        await p.goto(at);
        await p
          .getByRole('button', { name: /Runs|Results|History/ })
          .first()
          .click();
        await see(p, '@ada.bakes');
      }),
    ),
    t.test('settings stay saved; keys, invites, export and two-step sign-in work', () =>
      visit('settings', async (p) => {
        await signUp(p, 'set@ui.example', /^Find new leads/);
        await toSearch(p);
        // Team members and API keys need a bigger plan. In test mode, choosing one costs nothing.
        await p.goto(url + '/settings/profile');
        await see(p, 'Free, 200 credits once.');
        await p.getByRole('link', { name: 'Change plan' }).click();
        await p.waitForURL(/credits/);
        await btn(p, 'Choose Agency').click();
        await p.goto(url + '/settings/profile');
        await p.getByLabel('Business name').fill('Ada & Sons');
        await p.getByLabel('Currency').selectOption({ index: 1 });
        const cur = await p.getByLabel('Currency').inputValue();
        await reload(p);
        assert.equal(await p.getByLabel('Business name').inputValue(), 'Ada & Sons');
        assert.equal(await p.getByLabel('Currency').inputValue(), cur);
        await btn(p, 'Team', true).click();
        await p.getByLabel('Email to invite').fill('pal@ui.example');
        await btn(p, 'Send invite').click();
        const link = await p.getByRole('dialog').locator('code').innerText();
        await btn(p, 'Done').click();
        const c2 = await b.newContext(),
          q = await c2.newPage();
        await q.goto(link);
        await see(q, /Ada & Sons/);
        await q.getByLabel(/password/i).fill('password-2');
        await q.locator('button[type=submit]').click();
        await q.waitForURL(/home/);
        await c2.close();
        await see(p, 'pal@ui.example');
        await btn(p, 'API and webhooks').click();
        await btn(p, 'Create a key').click();
        const key = await p.getByRole('dialog').locator('code').innerText();
        await btn(p, 'Done').click();
        assert.equal((await fetch(url + '/v1/leads', { headers: { authorization: 'Bearer ' + key } })).status, 200);
        await btn(p, 'Privacy and sign-in').click();
        const [file] = await Promise.all([p.waitForEvent('download'), btn(p, 'Prepare download').click()]);
        assert.match(file.suggestedFilename(), /\.zip$/);
        await p.getByRole('switch', { name: 'Ask for a code when signing in' }).click();
        const secret = await p.getByRole('dialog').locator('code').innerText();
        await p.getByLabel('Code from your app').fill(code(secret));
        await btn(p, 'Turn on', true).click();
        await see(p, 'Two-step sign-in is on');
        await p.context().clearCookies();
        await p.goto(url + '/login');
        await p.getByLabel('Work email').fill('set@ui.example');
        await p.getByLabel('Password').fill('password-1');
        await p.locator('button[type=submit]').click();
        await p.getByLabel(/code/i).fill(code(secret));
        await p.locator('button[type=submit]').click();
        await p.waitForURL(/home/);
      }),
    ),
    t.test('a visitor tries the sample, writes to us, picks a plan and signs up', () =>
      visit('visitor', async (p) => {
        await p.goto(url);
        const demo = p.getByRole('region', { name: 'Leadyard with sample leads' });
        await p.getByRole('button', { name: 'My leads', exact: true }).first().scrollIntoViewIfNeeded();
        for (const name of ['My leads', 'Ready to buy']) {
          await p.locator('button[aria-pressed]').filter({ hasText: name }).first().click();
          await demo.getByRole('heading', { name }).first().waitFor();
        }
        assert.equal(new URL(p.url()).pathname, '/', 'the sample leaves the address alone');
        await p.locator('button[aria-pressed]').filter({ hasText: 'Search' }).first().click();
        await demo
          .getByRole('button', { name: /^Show email for/ })
          .first()
          .click();
        await demo
          .getByText(/1 credit used/)
          .first()
          .waitFor();
        const nav = p.getByRole('navigation').first();
        await nav.getByRole('link', { name: 'Contact' }).click();
        await p.waitForURL(/contact/);
        await p.getByLabel('Your name').fill('Ada');
        await p.getByLabel('Email', { exact: true }).fill('ada@ui.example');
        await btn(p, 'Send message').click();
        await see(p, 'Write your message first.');
        await p.getByLabel('Your message').fill('Hello');
        await btn(p, 'Send message').click();
        await see(p, 'Got it, thank you');
        await p.getByRole('link', { name: 'Remove your details' }).click();
        await p.getByLabel('Email or phone number to remove').fill('ada@ui.example');
        await p.getByLabel(/^Your name/).fill('Ada');
        await p.getByLabel('Where to send the confirmation').fill('ada@ui.example');
        await p.getByLabel(/^These details are mine/).check();
        await btn(p, 'Remove my details').click();
        await see(p, 'Request received');
        const back = p.url();
        await p.goto(mail('ada@ui.example').match(/http\S+/)![0]);
        await btn(p, 'Yes, delete it').click();
        await see(p, 'Done');
        await p.goto(back);
        await nav.getByRole('link', { name: 'Pricing' }).click();
        await p.waitForURL(/pricing/);
        await see(p, 'Growth fits.');
        for (const x of await p.locator('input[type=range]').all()) await x.fill('0');
        await see(p, 'Free covers your first month.');
        await p.goBack();
        await p.waitForURL(/remove-me/);
        await p.goForward();
        await p.getByRole('link', { name: 'Choose Growth' }).click();
        await p.waitForURL(/signup$/);
        await p.goBack();
        await see(p, 'Growth fits.');
        await p.goForward();
        await p.getByLabel('Work email').fill('visitor@ui.example');
        await p.getByLabel('Password').fill('password-1');
        await btn(p, 'Create account').click();
        await see(p, 'Check your email');
        await reload(p);
        await p.waitForURL(/verify/);
        const old = mail('visitor@ui.example');
        await p.getByLabel('Code').fill('123');
        await btn(p, 'Continue').click();
        await see(p, /That code is not right/);
        await btn(p, 'Send it again').click();
        await p.waitForTimeout(400);
        assert.notEqual(mail('visitor@ui.example'), old);
        await confirmMail(p, 'visitor@ui.example');
        await setUp(p, /^Find new leads/);
        await btn(p, 'Go to search').click();
        await see(p, 'Move to Growth?');
        await btn(p, 'Choose Growth').click();
        await see(p, /You are on Growth now/);
        await p.goto(url + '/settings/profile');
        await see(p, 'Growth, 2,000 credits a month.');
        await btn(p, 'Cancel plan').click();
        await p.getByRole('dialog').locator('button[type=submit]').click();
        await see(p, /ends on/);
        await btn(p, 'Sign out').click();
        await p.waitForURL(url + '/');
        await nav.getByRole('link', { name: 'Log in' }).click();
        await p.getByRole('link', { name: 'Forgot your password?' }).click();
        await see(p, 'Lost your key?');
        await p.getByLabel('Work email').fill('visitor@ui.example');
        await p.locator('button[type=submit]').click();
        await see(p, 'Email is not set up here.');
        await p.goto(mail('visitor@ui.example').match(/http\S+/)![0]);
        await p.getByLabel('New password').fill('password-3');
        await p.locator('button[type=submit]').click();
        await p.waitForURL(/home/);
        assert.equal((await p.goto(url + '/nope'))!.status(), 404);
        await see(p, /This one\s*got away/);
      }),
    ),
    t.test('the admin finds a customer, gives credits and a plan, and pauses them', () =>
      visit('admin', async (p) => {
        // A customer in their own browser. They must notice each change.
        const other = await b.newContext({ reducedMotion: 'reduce' }),
          c = await other.newPage();
        c.setDefaultTimeout(10000);
        try {
          await signUp(c, 'shop@ui.example', /^Automate my follow-up/);
          await btn(c, 'Build my first automation').click();
          await c.waitForURL(/automations\/a_/);
          await c.goto(url + '/home');
          await btn(c, /^Search/).waitFor();
          assert.equal(await c.getByRole('button', { name: 'Admin', exact: true }).count(), 0, 'customers see no admin link');
          assert.equal((await other.request.get(url + '/api/admin/overview')).status(), 404);

          await p.goto(url + '/admin');
          await see(p, 'Log in first');
          await signUp(p, 'boss@ui.example', /^Automate my follow-up/);
          await btn(p, 'Build my first automation').click();
          await p.waitForURL(/automations\/a_/);
          await p.goto(url + '/home');
          await btn(p, 'Admin', true).click();
          await p.waitForURL(/\/admin$/);
          await p.getByLabel(/^Password for/).fill('wrong-password');
          await btn(p, 'Open the admin pages').click();
          await see(p, /not right|wrong|does not match/i);
          await p.getByLabel(/^Password for/).fill('password-1');
          await btn(p, 'Open the admin pages').click();
          await see(p, 'Needs you');

          await p.getByLabel(/Find a customer/).fill('shop@ui.example');
          await p.keyboard.press('Enter');
          await p.waitForURL(/customers\?q=shop/);
          await p.locator('tbody .nm').first().click();
          await p.waitForURL(/customers\/\w+/);
          const has = async () => (await (await other.request.get(url + '/api/app/boot')).json()).credits as number,
            had = await has(),
            box = p.getByRole('dialog');
          await btn(p, 'Change credits').click();
          await box.getByLabel('How many').fill('300');
          await box.getByLabel(/^What they paid/).fill('4500');
          await box.getByRole('button', { name: 'Save' }).click();
          await box.waitFor({ state: 'detached' });
          await see(p, /4,500/);
          assert.equal(await has(), had + 300);
          assert.match(mail('shop@ui.example'), /300/);

          await btn(p, 'Change plan').click();
          await box.locator('select').selectOption({ label: 'Growth' });
          await box.getByRole('button', { name: 'Change plan' }).click();
          await box.waitFor({ state: 'detached' });
          await see(p, /Growth until/);
          assert.equal(await has(), had + 2300);

          await btn(p, 'Pause', true).click();
          await box.getByRole('button', { name: 'Pause' }).click();
          await box.waitFor({ state: 'detached' });
          await see(p, 'Paused');
          assert.equal((await other.request.get(url + '/api/app/boot')).status(), 403);
          await c.goto(url + '/home');
          await see(c, 'Your account is paused');
          if (process.env.UI_SHOTS) await c.screenshot({ path: path.join(process.env.UI_SHOTS, 'paused.png') });
          await btn(p, 'Open again').click();
          await box.getByRole('button', { name: 'Open again' }).click();
          await box.waitFor({ state: 'detached' });
          await see(p, 'Growth until');
          assert.equal((await other.request.get(url + '/api/app/boot')).status(), 200);
          await c.reload();
          await btn(c, /^Search/).waitFor();

          await p.goto(url + '/admin/log');
          for (const t of ['Added credits', 'Paused a customer', 'Opened a customer again']) await see(p, new RegExp(t));
          assert.equal((await p.goto(url + '/admin/nope'))!.status(), 404);

          // On a phone every page fits, and the rest of the menu is behind More.
          await p.setViewportSize({ width: 390, height: 844 });
          const wide: string[] = [];
          for (const s of ['', '/customers', '/users', '/payments', '/credits', '/keys', '/messages', '/system', '/log']) {
            await p.goto(url + '/admin' + s);
            await p.locator('.admin h1').waitFor();
            await p.locator('.spin').waitFor({ state: 'detached' });
            const w = await p.evaluate(() => document.documentElement.scrollWidth);
            if (w > 390) wide.push(s + ' is ' + w);
          }
          assert.deepEqual(wide, []);
          await btn(p, 'More').click();
          await p.getByRole('navigation', { name: 'All admin pages' }).getByRole('button', { name: 'Users' }).click();
          await see(p, 'shop@ui.example');
        } finally {
          await other.close();
        }
      }),
    ),
    t.test('every screen fits a phone', () =>
      visit(
        'phone',
        async (p) => {
          await signUp(p, 'phone@ui.example', /^Automate my follow-up/);
          await btn(p, 'Build my first automation').click();
          await p.waitForURL(/automations\/a_/);
          const build = new URL(p.url()).pathname;

          // Screens with something on them are the ones that get too wide.
          await p.goto(url + '/find');
          await search(p, 'people in fintech');
          assert.equal(await btn(p, 'Columns').count(), 0, 'only for tables');
          await btn(p, /^Filters/).click();
          await p.getByRole('checkbox', { name: 'Founder', exact: true }).check();
          await btn(p, /^Show \d+ leads?$/).click();
          await btn(p, 'Filters 2').waitFor();
          for (const i of [0, 1, 2]) await p.locator('tbody .k').nth(i).check();
          await see(p, '3 picked');
          await btn(p, 'Save to list').click();
          await btn(p, 'Save 3 leads').click();
          await p.evaluate(async () => {
            const post = (u: string, b: object) =>
              fetch('/api/app' + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
            await post('/conns/wa', { mode: 'test' });
            await post('/test/inbound', {
              ch: 'WhatsApp',
              addr: '+234800',
              name: 'Mango Kitchen',
              text: 'How much for two branches?',
            });
            await post('/tasks', { kind: 'Call', who: 'Mango Kitchen', what: 'Call them', text: 'Ask about branches' });
            await post('/deals', { name: 'Mango Kitchen', next: 'Asked for a price', val: 1500000 });
          });

          // An automation is a list of steps, and a new step goes between two others.
          await p.goto(url + build);
          const steps = p.getByRole('region', { name: 'Steps' }),
            names = () => steps.locator('.stc strong').allInnerTexts();
          await steps.getByRole('button', { name: /^Cold email that moves to WhatsApp/ }).click();
          await steps.locator('.stc').first().waitFor();
          const had = await names();
          assert.equal(await p.getByRole('region', { name: 'Canvas' }).count(), 0);
          await steps.locator('.stadd').first().click();
          await btn(p, 'Create a task for me').click();
          await btn(p, 'Done').click();
          assert.deepEqual(await names(), [had[0], 'Create a task for me', ...had.slice(1)]);
          await steps.getByRole('button', { name: 'Undo' }).click();
          assert.deepEqual(await names(), had);
          const no = steps.getByRole('region', { name: 'If no' }).last();
          if (await no.count()) {
            await no.locator('.stadd').first().click();
            await btn(p, 'Create a task for me').click();
            await btn(p, 'Done').click();
            assert.ok((await no.locator('.stc strong').allInnerTexts()).includes('Create a task for me'), 'on the right path');
          }

          await p.goto(url + '/settings');
          await p.locator('.sec select').selectOption({ label: 'Team' });
          await p.waitForURL(/settings\/team/);
          const bad: string[] = [],
            left = [
              build,
              '/home',
              '/find',
              '/signals',
              '/enrich',
              '/leads',
              '/automations',
              '/inbox',
              '/tasks',
              '/deals',
              '/reports',
              '/credits',
              '/settings/profile',
              '/settings/team',
              '/settings/conn',
              '/settings/alerts',
              '/settings/api',
              '/',
              '/how-it-works',
              '/pricing',
              '/contact',
              '/remove-me',
              '/privacy',
              '/terms',
              '/nope',
            ];
          await Promise.all(
            [1, 2, 3, 4].map(async () => {
              const t = await p.context().newPage();
              for (let s = left.shift(); s; s = left.shift()) {
                await t.goto(url + s);
                await t.locator('h1, h2').filter({ visible: true }).first().waitFor();
                await t.evaluate(() => document.fonts.ready);
                if (process.env.UI_SHOTS)
                  await t.screenshot({ path: path.join(process.env.UI_SHOTS, 'phone' + s.replace(/\/(a_\w+)?/g, '-') + '.png') });
                const w = await t.evaluate(() => document.documentElement.scrollWidth);
                if (w > 390) bad.push(s + ' is ' + w);
              }
              await t.close();
            }),
          );
          assert.deepEqual(bad, []);
          await p.goto(url + '/pricing');
          await p.locator('summary', { hasText: 'Menu' }).click();
          await p.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Contact' }).click();
          await p.waitForURL(/contact/);
          await p.goto(url + '/home');
          const bar = p.getByRole('navigation', { name: 'Phone menu' });
          await bar.getByRole('button', { name: 'More' }).click();
          await p.getByRole('navigation', { name: 'All pages' }).getByRole('button', { name: 'Reports' }).click();
          await see(p, 'By channel');
          await bar.getByRole('button', { name: 'Search' }).click();
          await btn(p, /^People ?30 people/).click();
          await p.locator('tbody .l').first().click();
          await btn(p, 'Close details').click();
          await p.getByRole('complementary', { name: 'Lead details' }).waitFor({ state: 'detached' });
        },
        { width: 390, height: 844 },
      ),
    ),
  ]);
});
