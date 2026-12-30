import { DAY, HOUR, all, biz, clock, credits, get, later, make, monday, runs, sent, settle, workspace } from './world.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { approve, auto, enroll, pickVariant, setLive } from '../server/engine.ts';
import { receive } from '../server/inbound.ts';
import { blocked, lead, saveLeads, patchSettings } from '../server/workspace.ts';
import { send } from '../server/channels.ts';
import { PLAYS, parse, graph } from '../shared/blocks.ts';

const EMAIL: [string, any] = ['email', { sub: 'Hi', msg: 'Hello {first name}' }];

test('the first ready-made automation runs from start to finish', async () => {
  monday();
  const ws = workspace({
      set: (s) => {
        s.example = 'https://example.org/demo';
      },
    }),
    a = make(ws, parse(PLAYS[0].text)!),
    [quiet, keen] = biz;
  saveLeads(ws, [quiet.id, keen.id], 'Restaurants');
  await settle();
  let S = sent(ws);
  assert.equal(S.length, 2);
  assert.ok(
    S.every((m) => m.ch === 'Email' && m.status === 'test' && !/[{}]/.test(m.text)),
    S[0]?.text,
  );
  assert.equal(lead(ws, quiet.id)!.status, 'Contacted');
  assert.equal(credits(ws), 1000 - 2 * 4);
  later(HOUR);
  await receive(ws, { ch: 'Email', addr: keen.email, text: 'Sounds good, how much is it?' });
  S = sent(ws);
  assert.equal(S.at(-1)!.ch, 'WhatsApp');
  assert.equal(S.at(-1)!.prospect, keen.id);
  assert.equal(get('SELECT stage FROM deals WHERE ws=?', ws)!.stage, 'Interested');
  assert.equal(lead(ws, keen.id)!.status, 'Replied');
  await settle();
  assert.equal(sent(ws).length, 3, 'nothing more goes out before the wait is over');
  later(3 * DAY);
  await settle();
  S = sent(ws);
  assert.equal(S.length, 4);
  assert.equal(S[3].prospect, quiet.id);
  assert.match(S[3].text, /example\.org\/demo/);
  assert.deepEqual(
    runs(a.id).map((r) => r.status),
    ['done', 'done'],
  );
});
test('someone who asks to stop is never written to again', async () => {
  monday();
  const ws = workspace(),
    a = make(ws, [[['tList'], EMAIL, ['wait'], EMAIL]]),
    [p] = biz;
  saveLeads(ws, [p.id], 'L');
  await settle();
  assert.equal(sent(ws).length, 1);
  await receive(ws, { ch: 'Email', addr: p.email, text: 'Please take me off your list' });
  assert.equal(runs(a.id)[0].status, 'stopped');
  assert.equal(lead(ws, p.id)!.status, 'Not interested');
  assert.ok(blocked(ws, p.email));
  later(5 * DAY);
  await settle();
  assert.equal(sent(ws).length, 1);
  await assert.rejects(send(ws, { ch: 'Email', prospect: p.id, text: 'Hi', side: 2 }), /asked not to be contacted/);
  assert.equal(enroll(a, [p.id]), 0);
});
test('a reply stops the follow-up unless the rule is off', async () => {
  for (const stop of [true, false]) {
    monday();
    const ws = workspace(),
      a = make(ws, [[['tList'], EMAIL, ['wait'], EMAIL]], { stop }),
      [p] = biz;
    saveLeads(ws, [p.id], 'L');
    await settle();
    await receive(ws, { ch: 'Email', addr: p.email, text: 'Who is this?' });
    later(4 * DAY);
    await settle();
    assert.equal(sent(ws).length, stop ? 1 : 2);
    assert.equal(runs(a.id)[0].status, stop ? 'stopped' : 'done');
  }
});
test('messages wait for working hours and skip the weekend', async () => {
  monday(20);
  const ws = workspace();
  make(ws, [[['tList'], EMAIL]]);
  saveLeads(ws, [biz[0].id], 'L');
  await settle();
  assert.equal(sent(ws).length, 0);
  later(11 * HOUR);
  await settle();
  assert.equal(sent(ws).length, 0, '07:00 is too early');
  later(1.1 * HOUR);
  await settle();
  assert.equal(sent(ws).length, 1);
  monday(9);
  later(5 * DAY);
  saveLeads(ws, [biz[1].id], 'L');
  await settle();
  assert.equal(sent(ws).length, 1, 'Saturday');
  later(2 * DAY);
  await settle();
  assert.equal(sent(ws).length, 2);
});
test('daily limits hold: new leads, credits and emails', async () => {
  monday();
  const ws = workspace(),
    ids = biz.slice(0, 12).map((b) => b.id),
    a = make(ws, [[['tList'], EMAIL]], { cap: '5' });
  saveLeads(ws, ids, 'L');
  await settle();
  assert.equal(sent(ws).length, 5);
  later(DAY);
  await settle();
  assert.equal(sent(ws).length, 10);
  assert.equal(runs(a.id).filter((r) => r.started).length, 10);
  monday();
  const w2 = workspace(),
    b = make(w2, [[['tList'], ['research'], EMAIL]], { budget: '6' });
  saveLeads(w2, ids, 'L');
  await settle();
  assert.equal(credits(w2), 994);
  assert.equal(sent(w2).length, 2);
  assert.match(runs(b.id)[5].res, /limit of 6 credits/);
  later(DAY);
  await settle();
  assert.equal(sent(w2).length, 4);
  monday();
  const w3 = workspace({
    set: (s) => {
      s.cfg.warm = true;
      s.warmFrom = clock.now();
    },
  });
  make(w3, [[['tList'], EMAIL]]);
  saveLeads(w3, ids, 'L');
  await settle();
  assert.equal(sent(w3).length, 10, 'a new address starts with 10 a day');
  later(DAY);
  await settle();
  assert.equal(sent(w3).length, 12);
});
test('running out of credits pauses without going below zero', async () => {
  monday();
  const ws = workspace({ credits: 7 }),
    a = make(ws, [[['tList'], ['research'], EMAIL]]);
  saveLeads(
    ws,
    biz.slice(0, 4).map((b) => b.id),
    'L',
  );
  await settle();
  assert.equal(credits(ws), 1);
  assert.equal(sent(ws).length, 2);
  assert.equal(runs(a.id).filter((r) => /out of credits/.test(r.res)).length, 2);
});
test('approval holds a message, and edits are what gets sent', async () => {
  monday();
  const ws = workspace(),
    a = make(ws, [[['tList'], ['gate'], EMAIL]]),
    [p] = biz;
  saveLeads(ws, [p.id], 'L');
  await settle();
  assert.equal(sent(ws).length, 0);
  const t = get('SELECT * FROM tasks WHERE ws=?', ws)!;
  assert.equal(t.kind, 'Approve');
  assert.match(t.text, /^Hello/);
  later(3 * DAY);
  await settle();
  assert.equal(sent(ws).length, 0, 'it never sends by itself');
  later(DAY);
  monday();
  await approve(runs(a.id)[0].id, 'My own words');
  assert.equal(sent(ws)[0].text, 'My own words');
});
test('a message with a gap becomes a task instead of being sent', async () => {
  monday();
  const ws = workspace();
  make(ws, [[['tList'], ['email', { sub: 'Hi', msg: 'See {example link}' }]]]);
  saveLeads(ws, [biz[0].id], 'L');
  await settle();
  assert.equal(sent(ws).length, 0);
  assert.match(get('SELECT what FROM tasks WHERE ws=?', ws)!.what, /example link/);
});
test('channel rules: WhatsApp needs consent, TikTok only answers within 48 hours, calls need consent', async () => {
  monday();
  const ws = workspace(),
    [p, q] = biz;
  saveLeads(ws, [p.id], 'L');
  await assert.rejects(send(ws, { ch: 'WhatsApp', prospect: p.id, text: 'Hi', side: 2 }), /has not agreed/);
  saveLeads(ws, [q.id], 'L', { optIn: true });
  assert.equal((await send(ws, { ch: 'WhatsApp', prospect: q.id, text: 'Hi', side: 2 })).status, 'test');
  assert.equal(credits(ws), 999);
  const c = await receive(ws, { ch: 'TikTok', addr: 'conv1', name: '@someone', text: 'Hello' });
  await send(ws, { ch: 'TikTok', conv: c!, text: 'Hi', side: 2 });
  later(49 * HOUR);
  await assert.rejects(send(ws, { ch: 'TikTok', conv: c!, text: 'Hi', side: 2 }), /within 48 hours/);
  monday();
  const a = make(ws, [[['tList'], ['call']]]);
  enroll(a, [p.id]);
  await settle();
  assert.match(get("SELECT what FROM tasks WHERE ws=? AND kind='Call'", ws)!.what, /has not agreed to an AI call/);
});
test('a TikTok message starts its automation once per conversation, only when it mentions the word', async () => {
  monday();
  const ws = workspace();
  make(ws, [
    [
      ['tTik', { has: 'price, cost' }],
      ['tt', { msg: 'Thanks {first name}!' }],
    ],
  ]);
  await receive(ws, { ch: 'TikTok', addr: 'x1', name: '@one', text: 'nice video' });
  await settle();
  assert.equal(sent(ws).length, 0);
  await receive(ws, { ch: 'TikTok', addr: 'x1', name: '@one', text: 'what does it COST' });
  await settle();
  assert.equal(sent(ws).length, 1);
  assert.equal(sent(ws)[0].text, 'Thanks @one!');
});
test('someone who has just written is answered at night too, and reply windows never close unanswered', async () => {
  monday(9);
  later(4 * DAY + 12 * HOUR);
  const ws = workspace();
  make(ws, [[['tTik'], ['tt', { msg: 'Thanks!' }], ['wait', { for: '1 day' }], ['tt', { msg: 'Still interested?' }]]], {
    stop: false,
  });
  await receive(ws, { ch: 'TikTok', addr: 'n1', name: '@night', text: 'hello' });
  await settle();
  assert.equal(sent(ws).length, 1, 'Friday 21:00');
  later(DAY + HOUR);
  await settle();
  assert.equal(sent(ws).length, 2, 'Monday would be too late for TikTok');
});
test('booking offers real times, and choosing one books the meeting', async () => {
  monday();
  const ws = workspace(),
    [p] = biz;
  make(ws, [[['tReply'], ['book']]]);
  saveLeads(ws, [p.id], 'L');
  await receive(ws, { ch: 'Email', addr: p.email, text: 'Yes, let us talk' });
  await settle();
  const offer = sent(ws)[0].text;
  assert.match(offer, /three times/);
  const time = offer.match(/(\w+) (\d\d:\d\d) or/)!;
  later(HOUR);
  await receive(ws, { ch: 'Email', addr: p.email, text: time[1] + ' at ' + time[2] + ' works' });
  assert.equal(lead(ws, p.id)!.status, 'Meeting');
  assert.match(
    sent(ws)
      .map((m) => m.text)
      .join('\n'),
    new RegExp('Booked for ' + time[1] + ' ' + time[2]),
  );
});
test('a schedule finds new leads, saves them and follows up', async () => {
  monday(6);
  const ws = workspace(),
    a = make(ws, [[['tTime', { every: 'Every Monday at 08:00' }], ['find', { msg: 'Restaurants in Lagos', n: '10' }], EMAIL]]);
  await settle();
  assert.equal(runs(a.id).length, 0);
  later(2.1 * HOUR);
  await settle();
  const n = get('SELECT COUNT(*) n FROM leads WHERE ws=?', ws)!.n;
  assert.ok(n > 0 && n <= 10);
  assert.equal(credits(ws), 1000 - n);
  assert.ok(sent(ws).length > 0);
  later(DAY);
  await settle();
  assert.equal(get('SELECT COUNT(*) n FROM leads WHERE ws=?', ws)!.n, n, 'once a week');
});
test('a signal starts the automation for good fits', async () => {
  monday();
  const ws = workspace(),
    a = make(ws, [[['tSig', { sig: 'Hiring' }], EMAIL]]),
    fit = all(
      "SELECT id FROM prospects WHERE ty='biz' AND json_extract(data,'$.ind')='Restaurants' AND json_extract(data,'$.city')='Lagos' AND json_extract(data,'$.site')='No website' AND email IS NOT NULL",
    )[0].id;
  await settle();
  const { signal } = await import('../server/public.ts');
  later(1000);
  signal(ws, fit, 'Bad review');
  later(61e3);
  await settle();
  assert.equal(runs(a.id).length, 0);
  signal(ws, fit, 'Hiring');
  later(61e3);
  await settle();
  assert.equal(runs(a.id).length, 1);
  assert.equal(lead(ws, fit)!.list, 'Ready to buy');
});
test('two versions split evenly, then the better one wins', async () => {
  monday();
  const ws = workspace(),
    a = make(ws, [[['tList'], ['ab']]], { cap: '500' }),
    node = a.graph.nodes.find((n) => n.k === 'ab')!;
  const { insert, id } = await import('../server/db.ts');
  for (let i = 0; i < 100; i++) {
    const side = pickVariant(a, node);
    insert('runs', {
      id: id('r'),
      ws,
      auto: a.id,
      prospect: 'x' + i,
      status: 'done',
      vars: JSON.stringify({ ab: { [node.id]: side } }),
      replied: side === 'b' && i % 3 === 0 ? 1 : 0,
      started: clock.now(),
    });
  }
  const S = runs(a.id).map((r) => JSON.parse(r.vars).ab[node.id]);
  assert.equal(S.filter((x) => x === 'a').length, 50);
  assert.equal(pickVariant(a, node), 'b');
});
test('an automation that is not ready cannot be switched on, and pauses when an app is disconnected', async () => {
  monday();
  const ws = workspace({ apps: [] });
  assert.throws(() => make(ws, [[['tList'], EMAIL]]), /Connect Gmail or Outlook before/);
  const g = graph([['tList'], EMAIL]);
  const w2 = workspace(),
    a = make(w2, g);
  (await import('../server/db.ts')).run("DELETE FROM conns WHERE ws=? AND app='gm'", w2);
  saveLeads(w2, [biz[0].id], 'L');
  await settle();
  assert.match(runs(a.id)[0].res, /Connect your email first/);
  assert.equal(sent(w2).length, 0);
  setLive(auto(a.id)!, false);
  patchSettings(w2, () => {});
});
