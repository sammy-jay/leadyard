import { biz, get, monday, workspace } from './world.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { connect } from '../server/connect.ts';
import { freshText, pollMail } from '../server/jobs.ts';
import { saveLeads } from '../server/workspace.ts';

/** Just enough of an IMAP server for one INBOX. */
const box: { from: string; raw: string }[] = [];
let refuse = false;
const imap = net.createServer((s) => {
  s.on('error', () => {});
  const say = (t: string) => s.write(t + '\r\n'),
    addr = (e: string) => '((NIL NIL "' + e.split('@')[0] + '" "' + e.split('@')[1] + '"))';
  say('* OK [CAPABILITY IMAP4rev1] ready');
  let buf = '';
  s.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\r\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const [tag, ...w] = line.split(' '),
        cmd = w.join(' ').toUpperCase();
      if (cmd.startsWith('LOGIN') || cmd.startsWith('AUTHENTICATE')) {
        say(refuse ? tag + ' NO [AUTHENTICATIONFAILED] Wrong password' : tag + ' OK [CAPABILITY IMAP4rev1] in');
        continue;
      }
      if (cmd.startsWith('CAPABILITY')) say('* CAPABILITY IMAP4rev1');
      if (cmd.startsWith('LIST') || cmd.startsWith('LSUB')) say('* LIST () "/" INBOX');
      if (cmd.startsWith('SELECT')) {
        say('* FLAGS (\\Seen)');
        say('* ' + box.length + ' EXISTS');
        say('* OK [UIDVALIDITY 7] ok');
        say('* OK [UIDNEXT ' + (box.length + 1) + '] ok');
      }
      if (cmd.startsWith('UID FETCH')) {
        const m = cmd.match(/UID FETCH (\d+)(:\*)?/)!,
          from = Number(m[1]);
        box.forEach((b, k) => {
          const u = k + 1;
          if (m[2] ? u < from : u !== from) return;
          if (cmd.includes('ENVELOPE'))
            say(
              '* ' + u + ' FETCH (UID ' + u + ' ENVELOPE (NIL "Re" ' + (addr(b.from) + ' ').repeat(6) + 'NIL "<m' + u + '@x>"))',
            );
          else {
            s.write('* ' + u + ' FETCH (UID ' + u + ' BODY[] {' + Buffer.byteLength(b.raw) + '}\r\n' + b.raw + ')\r\n');
          }
        });
      }
      if (cmd.startsWith('LOGOUT')) {
        say('* BYE');
        say(tag + ' OK bye');
        s.end();
        continue;
      }
      say(tag + ' OK done');
    }
  });
});
const letter = (from: string, text: string, n: number, extra = '') =>
  box.push({
    from,
    raw:
      'From: ' +
      from +
      '\r\nTo: me@testco.example\r\nSubject: Re: Hello\r\nMessage-ID: <m' +
      n +
      '@x>\r\n' +
      extra +
      '\r\n' +
      text +
      '\r\n',
  });

test('reading a mailbox keeps only new replies from saved leads', async (t) => {
  await new Promise<void>((r) => imap.listen(0, '127.0.0.1', r));
  t.after(() => imap.close());
  monday();
  const ws = workspace(),
    port = (imap.address() as net.AddressInfo).port,
    [p] = biz;
  saveLeads(ws, [p.id], 'L');
  const count = () => get('SELECT COUNT(*) n FROM msgs m JOIN convs c ON c.id=m.conv WHERE c.ws=? AND m.side=0', ws)!.n;
  connect(ws, 'gm', 'live', 'me', {
    host: '127.0.0.1',
    port: 1,
    user: 'me@testco.example',
    pass: 'x',
    imap: '127.0.0.1',
    imapPort: port,
  });
  letter(p.email, 'Old message from before', 1);
  await pollMail(ws);
  assert.equal(get("SELECT error FROM conns WHERE ws=? AND app='gm'", ws)!.error, null);
  assert.equal(count(), 0, 'old mail is left alone');
  letter('stranger@else.example', 'Buy my things', 2);
  letter(p.email, 'Yes, how much?\r\n\r\nOn Mon, 4 Jan 2027 at 09:00, Me <me@testco.example> wrote:\r\n> Hello', 3);
  letter(p.email, 'I am away', 4, 'Auto-Submitted: auto-replied\r\n');
  await pollMail(ws);
  await pollMail(ws);
  assert.equal(count(), 1);
  assert.equal(get('SELECT m.text FROM msgs m JOIN convs c ON c.id=m.conv WHERE c.ws=?', ws)!.text, 'Yes, how much?');
  refuse = true;
  await pollMail(ws);
  assert.ok(get("SELECT error FROM conns WHERE ws=? AND app='gm'", ws)!.error);
  refuse = false;
  letter(p.email, 'Still there?', 5);
  await pollMail(ws);
  assert.equal(count(), 2, 'it recovers after a problem');
  assert.equal(get("SELECT error FROM conns WHERE ws=? AND app='gm'", ws)!.error, null);
});
test('quoted history is removed from replies', () => {
  assert.equal(freshText('Fine by me\n\n> old text'), 'Fine by me');
  assert.equal(freshText('Fine\n\nFrom: a@b.c\nSent: now'), 'Fine');
  assert.equal(freshText('> only a quote'), '> only a quote');
});
