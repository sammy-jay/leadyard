// Leadyard's own email, against a mail server on this computer.
import './setup.ts';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';

const inbox: Buffer[] = [];
let mood = 0;
const smtp = new SMTPServer({
  disabledCommands: ['STARTTLS'],
  allowInsecureAuth: true,
  onAuth: (a, _s, done) => (a.password === 'right' ? done(null, { user: a.username }) : done(new Error('Wrong password'))),
  onData(s, _session, done) {
    const L: Buffer[] = [];
    s.on('data', (d) => L.push(d));
    s.on('end', () => {
      if (mood) return done(Object.assign(new Error('No'), { responseCode: mood }));
      inbox.push(Buffer.concat(L));
      done();
    });
  },
});
await new Promise<void>((r) => smtp.listen(0, '127.0.0.1', r));
after(() => smtp.close());
Object.assign(process.env, {
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: String((smtp.server.address() as AddressInfo).port),
  SMTP_USER: 'hello@shop.test',
  SMTP_PASS: 'right',
  MAIL_FROM: 'Leadyard <no-reply@your-domain>',
});
const { mailProblem, resend, sender } = await import('../server/mail.ts'),
  { client } = await import('./api.ts'),
  { all, clock } = await import('../server/db.ts');
const last = () => simpleParser(inbox[inbox.length - 1]);

test('a new customer gets their code by email, and never on the screen', async () => {
  assert.equal(await mailProblem(), '');
  assert.equal(sender(), 'Leadyard <hello@shop.test>', 'the placeholder address is not used');
  const c = client(),
    r = await c.post('/api/auth/signup', { email: 'new@shop.test', pass: 'password-1' });
  assert.deepEqual(r.json, { ok: true, verify: 'new@shop.test' });
  const m = await last(),
    code = m.text!.match(/\b\d{6}\b/)![0];
  assert.match(String(m.html), new RegExp('>' + code + '<'));
  assert.equal((await c.post('/api/auth/verify', { code })).status, 200);
  await c.post('/api/auth/forgot', { email: 'new@shop.test' });
  const reset = await last();
  assert.match(String(reset.html), /href="[^"]+\/reset\/[\w-]+"/);
  assert.match(reset.text!, /\/reset\/[\w-]+/);
});
test('names cannot put their own HTML in an email', async () => {
  await client().post('/api/remove', { what: 'x@shop.test', name: '<b>', email: 'evil"<img>@shop.test', mine: true });
  await client().post('/api/contact', {
    name: '<img src=x>',
    email: 'a@shop.test',
    topic: 'A demo for my team',
    text: '<script>1</script>',
  });
  assert.ok(!/<script>|<img/.test(String((await last()).html)));
});
test('a busy mail server is tried again, a refusal is not, and a waiting person is told', async () => {
  const c = client(),
    say = { name: 'A', email: 'a@shop.test', topic: 'A demo for my team', text: 'Later' },
    n = inbox.length;
  mood = 451;
  assert.equal((await c.post('/api/contact', say)).status, 200);
  assert.equal(all('SELECT 1 FROM mails').length, 1);
  assert.equal((await c.post('/api/auth/signup', { email: 'wait@shop.test', pass: 'password-1' })).json.failed, true);
  assert.equal(all('SELECT 1 FROM mails').length, 1, 'an old code must not arrive later');
  await resend();
  assert.equal(inbox.length, n);
  mood = 0;
  clock.offset += 61e3;
  await resend();
  assert.equal(inbox.length, n + 1);
  assert.equal(all('SELECT 1 FROM mails').length, 0);
  mood = 550;
  await c.post('/api/contact', say);
  assert.equal(all('SELECT 1 FROM mails').length, 0);
});
