import { biz, clock, get, make, monday, runs, settle, workspace } from './world.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';
import { app } from '../server/app.ts';
import { env } from '../server/env.ts';
import { connect } from '../server/connect.ts';
import { blocked, lead, saveLeads } from '../server/workspace.ts';
import { send } from '../server/channels.ts';

const inbox: { to: string; raw: Buffer }[] = [];
let broken = false;
const smtp = new SMTPServer({
  authOptional: true,
  disabledCommands: ['STARTTLS'],
  onData(s, session, done) {
    const L: Buffer[] = [];
    s.on('data', (d) => L.push(d));
    s.on('end', () => {
      if (broken) return done(new Error('Mailbox is busy'));
      inbox.push({ to: (session.envelope.rcptTo[0] as any).address, raw: Buffer.concat(L) });
      done();
    });
  },
});
test('real emails: personal text, tracking, threads, unsubscribe and retries', async (t) => {
  t.after(() => smtp.close());
  await new Promise<void>((r) => smtp.listen(0, '127.0.0.1', r));
  const port = (smtp.server.address() as any).port;
  monday();
  const ws = workspace({
    set: (s) => {
      s.biz = 'Testco';
      s.cfg.track = true;
    },
  });
  connect(ws, 'gm', 'live', 'me@testco.example', { host: '127.0.0.1', port, user: 'me@testco.example' });
  const [p, q] = biz;
  saveLeads(ws, [p.id], 'L');
  const r = await send(ws, {
    ch: 'Email',
    prospect: p.id,
    subject: 'Hello',
    text: 'Hi {first name}, see https://testco.example/a?b=1&c=2 <now>',
    side: 2,
  });
  assert.equal(r.status, 'sent');
  const m = await simpleParser(inbox[0].raw);
  assert.equal(inbox[0].to, p.email);
  assert.match(m.text!, /Unsubscribe: /);
  assert.match(String(m.html), /&lt;now&gt;/);
  assert.match(inbox[0].raw.toString(), /^List-Unsubscribe: </m);
  const html = String(m.html),
    path = (re: RegExp) => html.match(re)![1].replace(env.url, ''),
    click = path(/href="([^"]+\/c\/[^"]+)"/),
    open = path(/src="([^"]+)"/),
    off = path(/href="([^"]+\/u\/[^"]+)"/);
  await app.request(open);
  assert.equal(get("SELECT COUNT(*) n FROM activity WHERE ws=? AND kind='open'", ws)!.n, 0, 'an instant open is a scanner');
  clock.offset += 6e4;
  assert.equal((await app.request(open)).headers.get('content-type'), 'image/gif');
  await app.request(open);
  assert.equal(get("SELECT COUNT(*) n FROM activity WHERE ws=? AND kind='open'", ws)!.n, 1);
  const go = await app.request(click);
  assert.equal(go.headers.get('location'), 'https://testco.example/a?b=1&c=2');
  assert.equal(get('SELECT kind FROM signals WHERE ws=? AND prospect=?', ws, p.id)!.kind, 'Visited our site');
  await send(ws, { ch: 'Email', prospect: p.id, text: 'A second note', side: 2 });
  const m2 = await simpleParser(inbox[1].raw);
  assert.equal(m2.subject, 'Re: Hello');
  assert.equal(m2.inReplyTo, m.messageId);
  await app.request(off);
  assert.ok(!blocked(ws, p.email), 'opening the page is not enough');
  await app.request(off, { method: 'POST' });
  assert.ok(blocked(ws, p.email));
  assert.equal(lead(ws, p.id)!.status, 'Not interested');
  broken = true;
  const a = make(ws, [[['tList'], ['email', { sub: 'Hi', msg: 'Hello {first name}' }]]]);
  saveLeads(ws, [q.id], 'L');
  await settle();
  assert.equal(runs(a.id)[0].status, 'waiting');
  assert.match(runs(a.id)[0].res, /busy/);
  broken = false;
  clock.offset += 11 * 6e4;
  await settle();
  assert.equal(inbox.length, 3);
  assert.equal(inbox[2].to, q.email);
  assert.equal(runs(a.id)[0].status, 'done');
});
