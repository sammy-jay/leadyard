// Taking turns, with a door that only counts. Nothing may keep the turn for ever, and nothing may answer before it is saved.
import './setup.ts';
import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { away, later, settled, share, together, turn } from '../server/turns.ts';

let inside = 0,
  saves = 0,
  L: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
beforeEach(() => {
  inside = saves = 0;
  L = [];
  share({
    enter: async () => {
      await sleep(1);
      inside++;
    },
    leave: async () => {
      inside--;
      await sleep(1);
      saves++;
    },
  });
});
after(() => share(null));

test('the turn is given away while waiting for the outside world', async () => {
  await turn(async () => {
    assert.equal(inside, 1);
    await away(async () => assert.equal(inside, 0));
    assert.equal(inside, 1);
  });
  assert.deepEqual([inside, saves], [0, 2]);
  await assert.rejects(turn(() => away(() => Promise.reject(new Error('no')))));
  assert.equal(inside, 0);
});
test('work side by side takes a turn for each job, and none for whoever waits', async () => {
  const r = await turn(() => together([1, 2, 3].map((n) => () => away(async () => n * 2))));
  assert.deepEqual([r, inside], [[2, 4, 6], 0]);
});
test('something started and forgotten cannot stop the rest from being saved', async () => {
  let stray!: Promise<void>;
  await turn(async () => {
    stray = away(() => sleep(30)).then(() => void L.push('stray'));
    await sleep(5);
    L.push('changed something');
    saves = 0;
  });
  assert.ok(saves > 0);
  assert.deepEqual([inside, L], [0, ['changed something']]);
  await stray;
  await sleep(10);
  assert.equal(inside, 0);
  // It comes back while the rest is busy, and just when the rest ends.
  for (let ms = 0; ms < 60; ms += 4) {
    await turn(async () => {
      stray = away(() => sleep(2)).then(() => {});
      await sleep(ms);
    });
    await stray;
    assert.equal(inside, 0, 'after ' + ms);
  }
});
test('what is left for later is finished before the server may stop', async () => {
  await turn(async () => later('Later', () => away(() => sleep(20)).then(() => void L.push('later'))));
  assert.deepEqual(L, []);
  await settled();
  assert.deepEqual([L, inside], [['later'], 0]);
});
